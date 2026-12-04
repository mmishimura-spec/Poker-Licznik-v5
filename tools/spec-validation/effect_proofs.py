"""Financial and chip conservation across the selected facts of a terminal intent."""

from collections import Counter

from finance import entries_by_transaction

CASH_FIELDS = ("playerId", "fundingId")
CHIP_FIELDS = ("colorId", "chipSetVersionId", "denominationCents", "playerId")


def fact_key(ref):
    return ref["observationId"], ref["observationMovementId"]


def selected_facts(intent, evidence):
    scopes = {None: intent["observations"], **{step["stepId"]: step["observations"] for step in intent["recoverySteps"]}}
    facts = {}, {}
    for selected in evidence["selectedObservations"]:
        scope = selected["scope"]
        observation = next((row for row in scopes.get(scope.get("stepId"), ())
                            if row["observationId"] == selected["observationId"]), None)
        if (scope["intentId"] != intent["id"] or observation is None or observation["effect"] == "UNKNOWN"
            or not observation["confirmedByOperator"]
            or observation["cashMovements"] is None or observation["chipMovements"] is None):
            yield ("V3", "DBI-12", "selected_physical_observation", intent["id"])
            continue
        for collection, by_id in zip(("cashMovements", "chipMovements"), facts):
            for fact in observation[collection]:
                key = observation["observationId"], fact["observationMovementId"]
                if key in by_id:
                    yield ("V3", "DBI-12", "duplicate_observed_fact", intent["id"], key)
                by_id[key] = (observation["technicalRevision"], fact)
    return facts


def consume_compensations(records, facts, used, amount_field, cash, intent_id):
    keys = ("inFact", "outFact") if cash else ("firstFact", "oppositeFact")
    fields = CASH_FIELDS if cash else CHIP_FIELDS
    for pair in records:
        first_key, second_key = (fact_key(pair[field]) for field in keys)
        left, right = facts.get(first_key), facts.get(second_key)
        if left is None or right is None or first_key == second_key:
            yield ("V3", "DBI-12", "compensation_fact_reference", intent_id)
            continue
        first_order, first = left
        second_order, second = right
        inverse = (
            (first["direction"], second["direction"]) == ("CASH_IN", "CASH_OUT") if cash
            else (first["source"], first["destination"]) == (second["destination"], second["source"])
        )
        if not inverse or first_order >= second_order or any(first[field] != second[field] for field in fields):
            yield ("V4", "compensation_context", intent_id)
        used[first_key] += pair[amount_field]
        used[second_key] += pair[amount_field]


def cash_assignment_errors(intent, proof, facts, index, entries, used):
    identity = intent["id"]
    tx_ids = set(proof["ledgerTransactionIds"])
    sources = {}
    allocations = Counter()
    physical_entries = {}
    counterpart_used = Counter()
    for key in tx_ids:
        tx = index["ledgerTransactions"].get(key)
        if tx is not None and tx["cashEffectType"] in {"CASH_IN", "CASH_OUT"}:
            for row in entries[key]:
                if index["accounts"].get(row["accountId"], {}).get("type") == "CASH":
                    physical_entries[row["id"]] = row
    for split in proof["cashSourceAllocations"]:
        key = fact_key(split["fact"]), split["cashEntryId"]
        if key in sources:
            yield ("V4", "duplicate_cash_source_allocation", identity)
        sources[key] = split

    for link in proof["cashAssignments"]:
        key = fact_key(link["fact"])
        value = facts.get(key)
        if value is None:
            yield ("V3", "DBI-12", "cash_assignment_selected_fact", identity)
            continue
        _, fact = value
        amount = link["amountCents"]
        used[key] += amount
        if link["kind"] == "NON_LEDGER":
            control = index["cashReconciliations"].get(link["controlId"])
            if (not control or intent["payload"].get("controlId") != control["id"]
                or identity not in control["operationIntentIds"]):
                yield ("V3", "DBI-12", "non_ledger_control", identity)
                continue
            allowed = {
                "CASH_SHORTAGE_REPLENISH": ("CR07", "CASH_IN"),
                "CASH_CONTROL_RESOLVE": ("CR08", "CASH_OUT"),
            }
            if (allowed.get(intent["operationType"]) != (control["causeCode"], fact["direction"])
                or fact["playerId"] is not None or fact["fundingId"] is not None):
                yield ("V4", "non_ledger_cash_scope", identity)
            continue
        entry_id = link["entryId"]
        row = physical_entries.get(entry_id)
        if row is None:
            yield ("V3", "DBI-12", "cash_assignment_physical_entry", identity, entry_id)
            continue
        tx = index["ledgerTransactions"][row["transactionId"]]
        if (tx["cashEffectType"] != fact["direction"]
            or (row["signedAmountCents"] > 0) != (fact["direction"] == "CASH_IN")
            or tx["playerId"] is not None and tx["playerId"] != fact["playerId"]):
            yield ("V4", "cash_assignment_direction_or_owner", identity, entry_id)
        if (intent["operationType"] in {"BUY_IN", "REBUY"}
            and intent["payload"].get("fundingId") != fact["fundingId"]):
            yield ("V3", "DBI-12", "cash_assignment_funding_source", identity, entry_id)
        allocations[entry_id] += amount
        split = sources.pop((key, entry_id), None)
        if split is None or split["amountCents"] != amount or any(split[field] != fact[field] for field in CASH_FIELDS):
            yield ("V4", "cash_source_allocation_required", identity, entry_id)
            continue
        if sum(item["amountCents"] for item in split["counterparts"]) != amount:
            yield ("V4", "cash_counterparts_total", identity, entry_id)
        seen = set()
        for item in split["counterparts"]:
            counterpart_id = item["entryId"]
            other = index["ledgerEntries"].get(counterpart_id)
            account = index["accounts"].get(other["accountId"]) if other else None
            if (not account or account["type"] not in {"PLAYER_RESERVE", "GAME_POOL"}
                or other["transactionId"] != row["transactionId"]
                or (other["signedAmountCents"] > 0) == (row["signedAmountCents"] > 0)
                or counterpart_id in seen):
                yield ("V3", "DBI-12", "cash_counterpart", identity, counterpart_id)
                continue
            seen.add(counterpart_id)
            if (account["type"] == "PLAYER_RESERVE" and account["ownerId"] != fact["playerId"]
                or account["type"] == "GAME_POOL" and (account["ownerId"] != intent["sessionId"]
                    or fact["fundingId"] is None)
            ):
                yield ("V4", "cash_counterpart_owner", identity, counterpart_id)
            counterpart_used[counterpart_id] += item["amountCents"]
            if counterpart_used[counterpart_id] > abs(other["signedAmountCents"]):
                yield ("V4", "cash_counterpart_overallocated", identity, counterpart_id)

    if sources:
        yield ("V4", "cash_source_without_assignment", identity)
    if dict(allocations) != {key: abs(row["signedAmountCents"]) for key, row in physical_entries.items()}:
        yield ("V4", "cash_entry_coverage", identity)
    yield from residual_funding_errors(intent, proof, index, entries, counterpart_used)


def chip_assignment_errors(intent, proof, facts, index, used):
    identity = intent["id"]
    movements = {key: index["chipMovements"][key] for key in proof["chipMovementIds"] if key in index["chipMovements"]}
    allocated = Counter()
    for link in proof["chipAssignments"]:
        key = fact_key(link["fact"])
        value = facts.get(key)
        movement = movements.get(link["movementId"])
        if value is None or movement is None:
            yield ("V3", "DBI-12", "chip_assignment_reference", identity)
            continue
        _, fact = value
        move_fields = ("chipColorId", *CHIP_FIELDS[1:], "source", "destination")
        observed_fields = (*CHIP_FIELDS, "source", "destination")
        if tuple(movement[field] for field in move_fields) != tuple(fact[field] for field in observed_fields):
            yield ("V4", "chip_assignment_edge_or_owner", identity, movement["id"])
        used[key] += link["quantity"]
        allocated[movement["id"]] += link["quantity"]
    accounting_only = set()
    if intent["operationType"] == "CORRECTION":
        for planned in intent["payload"]["planData"]["movements"]:
            key = planned["movementId"]
            row = movements.get(key)
            if (row is not None and planned["movementPlanId"] is None
                and all(row.get(field) == value for field, value in planned.items()
                        if field not in {"movementId", "movementPlanId"})):
                accounting_only.add(key)
    for key, row in movements.items():
        must_cover = row["type"] != "REVERSAL" and key not in accounting_only
        if key in accounting_only and key in allocated:
            yield ("V4", "accounting_movement_claimed_as_physical", identity, key)
        if (must_cover or key in allocated) and allocated[key] != row["quantity"]:
            yield ("V4", "chip_movement_coverage", identity, key)


def terminal_effect_errors(data, index):
    entries = entries_by_transaction(data["ledgerEntries"])
    for intent in data["operationIntents"]:
        proof = intent["resolutionEvidence"]
        if proof is None:
            continue
        identity = intent["id"]
        cash, chips = yield from selected_facts(intent, proof)
        cash_used, chip_used = Counter(), Counter()
        gross = Counter()
        for _, row in cash.values():
            gross[row["direction"]] += row["amountCents"]
        if (gross["CASH_IN"], gross["CASH_OUT"]) != (proof["cashInCents"], proof["cashOutCents"]):
            yield ("V4", "selected_cash_gross", identity)
        yield from consume_compensations(proof["cashCompensations"], cash, cash_used, "amountCents", True, identity)
        yield from consume_compensations(proof["chipCompensations"], chips, chip_used, "quantity", False, identity)
        refunded = {row["fundingId"] for row in intent["terminalFundingEvents"] if row["cashReturnedCents"] > 0}
        if intent["operationType"] == "REBUY" and any(
            cash.get(fact_key(row["outFact"]), (None, {}))[1].get("fundingId") in refunded
            for row in proof["cashCompensations"]
        ):
            yield ("V4", "rebuy_surplus_requires_gross_postings", identity)
        yield from booked_plan_errors(intent, proof, index, entries)
        yield from cancelled_net_errors(intent, cash, chips)
        yield from cash_assignment_errors(intent, proof, cash, index, entries, cash_used)
        yield from chip_assignment_errors(intent, proof, chips, index, chip_used)
        if dict(cash_used) != {key: row["amountCents"] for key, (_, row) in cash.items()}:
            yield ("V4", "cash_fact_coverage", identity)
        if dict(chip_used) != {key: row["quantity"] for key, (_, row) in chips.items()}:
            yield ("V4", "chip_fact_coverage", identity)


def booked_plan_errors(intent, proof, index, entries):
    selections = proof["selectedObservations"]
    if (intent["status"] != "COMMITTED" or len(selections) != 1
        or selections[0]["scope"]["kind"] != "ORIGINAL"
        or not any(row["observationId"] == selections[0]["observationId"] and row["effect"] == "FULL"
                   for row in intent["observations"])):
        return
    planned = intent["payload"]["planData"]
    for field, table, identity_field, actual_ids in (
        ("transactions", "ledgerTransactions", "transactionId", proof["ledgerTransactionIds"]),
        ("movements", "chipMovements", "movementId", proof["chipMovementIds"]),
    ):
        planned_rows = {row[identity_field]: row for row in planned[field]}
        if set(planned_rows) != set(actual_ids):
            yield ("V4", "full_commit_planned_effect_ids", intent["id"], table)
        for key in planned_rows.keys() & index[table].keys():
            record = index[table][key]
            row = planned_rows[key]
            if any(record.get(name) != value for name, value in row.items()
                   if name not in {identity_field, "entries", "movementPlanId"}):
                yield ("V4", "full_commit_planned_effect", intent["id"], key)
            if field == "transactions":
                expected = {item["entryId"]: (item["accountId"], item["signedAmountCents"], item["lineNumber"])
                            for item in row["entries"]}
                booked = {item["id"]: (item["accountId"], item["signedAmountCents"], item["lineNumber"])
                          for item in entries[key]}
                if expected != booked:
                    yield ("V4", "full_commit_planned_ledger_entries", intent["id"], key)


def cancelled_net_errors(intent, cash, chips):
    if intent["status"] != "CANCELLED":
        return
    balances = Counter()
    quantities = Counter()
    for _, row in cash.values():
        key = tuple(row[field] for field in CASH_FIELDS)
        balances[key] += row["amountCents"] if row["direction"] == "CASH_IN" else -row["amountCents"]
    for _, row in chips.values():
        scope = tuple(row[field] for field in CHIP_FIELDS)
        quantities[scope, row["destination"]] += row["quantity"]
        quantities[scope, row["source"]] -= row["quantity"]
    if any(balances.values()) or any(quantities.values()):
        yield ("V4", "cancelled_intent_has_net_effect", intent["id"])


def cash_control_booking_errors(data, index):
    """Distinguish reconstructed cash in the ledger from a real foreign cash return."""
    entries = entries_by_transaction(data["ledgerEntries"])
    corrections = {event["payload"]["correctionBatchId"] for event in data["auditEvents"]
                   if event["payload"]["action"] == "CORRECTION_COMMITTED"}
    audits = {
        event["payload"]["batchId"]: event for event in data["auditEvents"]
        if event["payload"]["action"] == "CASH_MISMATCH_RESOLVED" and event["payload"]["stage"] == "RECORD_COMMITTED"
    }
    assigned_entries = set()
    for control in data["cashReconciliations"]:
        for batch in control["resolutionEvidence"]:
            identity = batch["batchId"]
            facts = {row["factId"]: row for row in batch["facts"]}
            sums = Counter()
            booked = Counter()
            cash_return = batch["kind"] == "FOREIGN_CASH_RETURN"
            if cash_return:
                intent = index["operationIntents"].get(batch["operationIntentId"])
                proof = intent["resolutionEvidence"] if intent is not None else None
                if (batch["cause"] != "CR08" or batch["transactionIds"] or proof is None
                    or intent["operationType"] != "CASH_CONTROL_RESOLVE" or intent["payload"].get("controlId") != control["id"]):
                    yield ("V3", "DBI-12", "foreign_cash_intent_or_part", identity)
                    continue
                actual_return = sum(row["amountCents"] for row in proof["cashAssignments"] if row["kind"] == "NON_LEDGER"
                                    and row["controlId"] == control["id"])
            else:
                if any(index["ledgerTransactions"].get(key, {}).get("type") in {"BUY_IN", "REBUY", "CARRY_IN"}
                       for key in batch["transactionIds"]):
                    yield ("V4", "B03", "new_funding_requires_prior_intent", identity)
                marker = audits.get(identity)
                if (batch["operationIntentId"] is not None or not marker or marker["payload"]["controlId"] != control["id"]
                    or (marker["dataGenerationId"], marker["technicalRevision"]) != (
                        batch["dataGenerationId"], batch["technicalRevision"]
                    )):
                    yield ("V3", "DBI-12", "cash_control_booked_batch", identity)

            for assignment in batch["assignments"]:
                fact = facts.get(assignment["factId"])
                amount = assignment["amountCents"]
                if fact is None:
                    yield ("V3", "DBI-12", "cash_control_fact", identity)
                    continue
                sums[fact["factId"]] += amount
                entry_id = assignment["entryId"]
                if cash_return:
                    if entry_id is not None or fact["kind"] != "FOREIGN_CASH":
                        yield ("V4", "foreign_cash_has_ledger_or_wrong_fact", identity)
                    continue
                entry = index["ledgerEntries"].get(entry_id)
                transaction = index["ledgerTransactions"].get(entry["transactionId"]) if entry else None
                if (not transaction or transaction["id"] not in batch["transactionIds"]
                    or index["accounts"].get(entry["accountId"], {}).get("type") != "CASH"
                    or entry_id in assigned_entries
                    or marker and transaction["businessRevision"] != marker["businessRevision"]):
                    yield ("V3", "DBI-12", "cash_control_ledger_entry", identity)
                    continue
                if (transaction["cashEffectType"] != "RECORD_CORRECTION" or fact["kind"] == "FOREIGN_CASH"
                    or (entry["signedAmountCents"] > 0) != (fact["kind"] == "OMITTED_RECEIPT")
                    or transaction["playerId"] not in (fact["playerId"], None)):
                    yield ("V4", "cash_control_booked_owner_or_direction", identity)
                if fact["kind"] == "OMITTED_RECEIPT" and (
                    transaction["type"] != "CORRECTION" or transaction.get("correctionBatchId") not in corrections
                    or transaction.get("revisionId") not in index["gameRevisions"]
                ):
                    yield ("V4", "B03", "cash_receipt_requires_existing_funding_correction", identity)
                if fact["kind"] == "OMITTED_WITHDRAWAL" and transaction["type"] == "CASH_WITHDRAWAL" and any(
                    index["accounts"].get(other["accountId"], {}).get("type") == "PLAYER_RESERVE"
                    and index["accounts"][other["accountId"]]["ownerId"] != fact["playerId"]
                    for other in entries[transaction["id"]]
                ):
                    yield ("V4", "cash_control_withdrawal_reserve_owner", identity)
                booked[entry_id] += amount
            assigned_entries.update(booked)
            if cash_return:
                if sum(sums.values()) != actual_return or any(sums[key] > row["amountCents"] for key, row in facts.items()):
                    yield ("V4", "foreign_cash_return_coverage", identity)
            else:
                if dict(sums) != {key: row["amountCents"] for key, row in facts.items()}:
                    yield ("V4", "cash_control_fact_coverage", identity)
                if any(amount != abs(index["ledgerEntries"][key]["signedAmountCents"]) for key, amount in booked.items()):
                    yield ("V4", "cash_control_entry_coverage", identity)


def residual_funding_errors(intent, proof, index, entries, counterpart_used):
    """Match the post-allocation residual to the retained carry of BUY_IN/REBUY."""
    funding = intent["terminalFundingEvents"]
    if intent["operationType"] not in {"BUY_IN", "REBUY"} or intent["status"] == "CANCELLED" or len(funding) != 1:
        return
    row = funding[0]
    if not set(row["transactionIds"]) <= set(proof["ledgerTransactionIds"]):
        yield ("V3", "DBI-12", "funding_residual_transactions", intent["id"])
        return
    expected = Counter()
    expected["PLAYER_RESERVE", row["playerId"]] = row["reserveUsedCents"]
    expected["GAME_POOL", intent["sessionId"]] = -row["reserveUsedCents"]
    actual = Counter()
    for tx in row["transactionIds"]:
        for line in entries[tx]:
            account = index["accounts"].get(line["accountId"])
            if account is None or account["type"] == "CASH":
                continue
            cents = line["signedAmountCents"]
            paired = counterpart_used[line["id"]]
            actual[account["type"], account["ownerId"]] += cents + (paired if cents < 0 else -paired)
    if actual != expected:
        yield ("V4", "funding_non_cash_carry_residual", intent["id"])
