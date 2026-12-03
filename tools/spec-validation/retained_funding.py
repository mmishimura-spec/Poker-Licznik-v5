"""Cross-check retained funding, its journal anchors and historical projections."""

from collections import Counter, defaultdict

from closures import CLOSING_ACTIONS, audit_order, scope_of
from funding import EVIDENCE_TABLES, amounts, evidence_key, financial_errors, reference_exists

ISSUE_ACTIONS = {"BUY_IN_COMMITTED": "OPENING", "REBUY_COMMITTED": "REBUY"}
TERMINAL_ACTIONS = {"INTENT_COMMITTED", "INTENT_RESOLVED_PARTIAL"}


def funding_history_errors(data, index):
    events = sorted(data["auditEvents"], key=audit_order)
    by_commit, issues = defaultdict(list), defaultdict(list)
    for event in events:
        by_commit[event["technicalRevision"]].append(event)
        if event["payload"]["action"] in ISSUE_ACTIONS:
            issues[event["payload"]["fundingId"]].append(event)
    source, participant_by_funding = {}, {}

    def enroll(funding, session, intent=None, batch=None, control=None):
        key = funding["fundingId"]
        if key in source:
            yield ("V3", "DBI-12", "funding_id_reused", key)
            return
        anchors = issues[key]
        source[key] = (funding, session)
        if len(anchors) != 1:
            yield ("V3", "DBI-12", "funding_issue_audit", key)
            return
        event = anchors[0]
        payload = event["payload"]
        same_commit = by_commit[event["technicalRevision"]]
        if (ISSUE_ACTIONS[payload["action"]] != funding["type"] or payload["session"]["sessionId"] != session
            or event["sessionId"] != session or payload["playerId"] != funding["playerId"]
            or event["playerId"] != funding["playerId"] or event["receipt"] is not None
            or set(payload["ledger"]["transactionIds"]) != set(funding["transactionIds"])
            or set(payload["chips"]["movementIds"]) != set(funding["movementIds"])):
            yield ("V3", "DBI-12", "funding_issue_context", key)
        if intent is not None:
            participant_by_funding[key] = intent["payload"].get("participantId")
            owners = [row for row in same_commit if row["payload"]["action"] in TERMINAL_ACTIONS
                      and row["operationIntentId"] == intent["id"]
                      and row["payload"]["intentId"] == intent["id"]
                      and owns_receipt(row, intent["id"], "FINAL")]
            expected_operation = "BUY_IN" if funding["type"] == "OPENING" else "REBUY"
            if (event["operationIntentId"] != intent["id"] or len(owners) != 1
                or intent["operationType"] != expected_operation or intent["payload"].get("fundingId") != key
                or not set(funding["transactionIds"]) <= set(intent["committedTransactionIds"])
                or not set(funding["movementIds"]) <= set(intent["committedMovementIds"])):
                yield ("V3", "DBI-12", "funding_original_commit", key)
        else:
            participant = next((batch["fundingProofs"][binding["proofIndex"]]["participantId"]
                                for binding in batch["fundingBindings"] if binding["fundingId"] == key
                                and binding["proofIndex"] < len(batch["fundingProofs"])), None)
            participant_by_funding[key] = participant
            owners = [row for row in same_commit if row["payload"]["action"] == "CASH_MISMATCH_RESOLVED"
                      and row["payload"]["stage"] == "RECORD_COMMITTED"
                      and row["payload"]["batchId"] == batch["batchId"] and row["payload"]["controlId"] == control["id"]
                      and owns_receipt(row, None, "NON_PHYSICAL")]
            if (event["operationIntentId"] is not None or len(owners) != 1
                or not funding["transactionIds"] or not set(funding["transactionIds"]) <= set(batch["transactionIds"])
                or (event["technicalRevision"], event["dataGenerationId"]) != (
                    batch["technicalRevision"], batch["dataGenerationId"]
                )):
                yield ("V3", "DBI-12", "funding_reconstructed_commit", key)
        if payload["action"] == "BUY_IN_COMMITTED":
            if intent is not None and (payload.get("provenance") != "ORIGINAL"
                or payload.get("allocationId") != intent["payload"].get("allocation", {}).get("allocationId")):
                yield ("V3", "DBI-12", "funding_opening_allocation", key)
            if batch is not None and (payload.get("provenance"), payload.get("batchId"), payload.get("controlId")) != (
                "RECONSTRUCTED", batch["batchId"], control["id"]
            ):
                yield ("V3", "DBI-12", "funding_opening_control", key)
        if payload["action"] == "REBUY_COMMITTED":
            source_kind = intent["payload"].get("source") if intent is not None else "CASH"
            if payload["source"] != source_kind:
                yield ("V3", "DBI-12", "funding_rebuy_source", key)
        expected_session = payload["session"]["sessionId"]
        for field, table in (("transactionIds", "ledgerTransactions"), ("movementIds", "chipMovements")):
            for identity in funding[field]:
                row = index[table].get(identity)
                if (row is None or row["businessRevision"] != event["businessRevision"]
                    or row["sessionId"] != expected_session or row["operationIntentId"] != event["operationIntentId"]):
                    yield ("V3", "DBI-12", "funding_effect_commit", key, identity)

    for intent in data["operationIntents"]:
        operation = intent["operationType"]
        funded = operation in {"BUY_IN", "REBUY"} and intent["status"] in {"COMMITTED", "RESOLVED_PARTIAL"}
        sources = intent["terminalFundingEvents"]
        if len(sources) != int(funded):
            yield ("V2", "terminal_funding_cardinality", intent["id"])
        for funding in sources:
            yield from enroll(funding, intent["sessionId"], intent=intent)
    for control in data["cashReconciliations"]:
        for batch in control["resolutionEvidence"]:
            yield from retained_proof_errors(batch, index)
            for funding in batch["fundingEvents"]:
                yield from enroll(funding, batch["fundingSessionId"], batch=batch, control=control)
    for key in issues.keys() - source.keys():
        yield ("V3", "DBI-12", "funding_audit_without_source", key)

    yield from funding_projection_errors(events, source, index, participant_by_funding)


def owns_receipt(event, intent_id, phase):
    receipt = event["receipt"]
    return (receipt is not None and receipt["kind"] == "STANDARD" and receipt["intentId"] == intent_id
            and receipt["phase"] == phase and receipt["outcome"]["kind"] == "COMMITTED")


def retained_proof_errors(batch, index):
    proof_set = batch["fundingProofs"]
    sources = {row["fundingId"]: row for row in batch["fundingEvents"]}
    if not (proof_set or sources or batch["fundingBindings"] or batch["fundingSessionId"] is not None):
        return
    key = batch["batchId"]
    if (batch["kind"] != "RECORD_CORRECTION" or batch["cause"] not in {"CR03", "CR09"}
        or batch["operationIntentId"] is not None or batch["fundingSessionId"] is None):
        yield ("V2", "reconstruction_illegal_batch", key)
    if (len(proof_set) != len(sources) or len(sources) != len(batch["fundingBindings"])
        or sorted(row["proofIndex"] for row in batch["fundingBindings"]) != list(range(len(proof_set)))
        or {row["fundingId"] for row in batch["fundingBindings"]} != sources.keys()):
        yield ("V2", "funding_proof_binding", key)
        return
    facts = {row["factId"]: row for row in batch["facts"]}
    uses = Counter()
    assignments = defaultdict(list)
    for assignment in batch["assignments"]:
        assignments[assignment["factId"]].append(assignment)
    for binding in batch["fundingBindings"]:
        proof = proof_set[binding["proofIndex"]]
        source = sources[binding["fundingId"]]
        participant = index["gameParticipants"].get(proof["participantId"])
        if participant is not None:
            game = index["games"].get(participant["gameId"])
            if (participant["playerId"] != proof["playerId"] or game is None or game["sessionId"] != proof["sessionId"]):
                yield ("V3", "DBI-12", "funding_proof_roster", key)
        if (proof["sessionId"] != batch["fundingSessionId"] or source["playerId"] != proof["playerId"]
            or source["type"] != proof["type"] or source["confirmedAt"] != proof["occurredAt"]
            or not proof["references"] or len({evidence_key(ref) for ref in proof["references"]}) != len(proof["references"])):
            yield ("V3", "DBI-12", "funding_proof_context", key)
        gross = []
        for field, kind in (("receivedFactIds", "OMITTED_RECEIPT"), ("returnedFactIds", "OMITTED_WITHDRAWAL")):
            total = 0
            for fact_id in proof[field]:
                uses[fact_id] += 1
                fact = facts.get(fact_id)
                if (fact is None or (fact["kind"], fact["playerId"]) != (kind, proof["playerId"])
                    or uses[fact_id] != 1):
                    yield ("V3", "DBI-12", "funding_proof_fact", key, fact_id)
                    continue
                total += fact["amountCents"]
                for ref in fact["referenceIds"]:
                    if ref["kind"] not in {"OPERATION_INTENT", "PHYSICAL_OBSERVATION"}:
                        continue
                    linked = index["operationIntents"].get(ref.get("intentId", ref.get("id")))
                    operation = "BUY_IN" if proof["type"] == "OPENING" else "REBUY"
                    if linked is not None and (linked["sessionId"], linked["playerId"], linked["operationType"]) == (
                        proof["sessionId"], proof["playerId"], operation
                    ) and (ref["kind"] == "PHYSICAL_OBSERVATION" or linked["payload"].get("fundingId") == source["fundingId"]):
                        yield ("V3", "DBI-12", "funding_fact_already_belongs_to_intent", key, fact_id)
                links = assignments[fact_id]
                if (sum(row["amountCents"] for row in links) != fact["amountCents"]
                    or any(index["ledgerEntries"].get(row["entryId"], {}).get("transactionId") not in source["transactionIds"]
                           for row in links)):
                    yield ("V3", "DBI-12", "funding_fact_booking", key, fact_id)
            gross.append(total)
        cash, returned = gross
        expected = (cash, proof["reserveUsedCents"], proof["allocatedCents"], proof["cashAddedToReserveCents"], returned)
        if (amounts(source) != expected or cash == 0
            or proof["source"] != ("MIXED" if proof["reserveUsedCents"] else "CASH")
            or proof["type"] == "REBUY" and proof["reserveUsedCents"]
            or sorted(proof["issuedChips"], key=lambda row: row["colorId"]) != sorted(source["issuedChips"], key=lambda row: row["colorId"])):
            yield ("V4", "funding_proof_gross_or_chip_projection", key)


def funding_projection_errors(events, source, index, participant_by_funding=None):
    active, roster = defaultdict(dict), defaultdict(dict)
    seen_corrections = {}
    snapshots = {}
    ended_sessions = set()
    if participant_by_funding is None:
        participant_by_funding = {}
    for event in events:
        payload = event["payload"]
        action = payload["action"]
        if action == "SESSION_PLAYER_ADDED":
            roster[payload["session"]["sessionId"]][payload["playerId"]] = payload["participantId"]
        elif action in ISSUE_ACTIONS:
            key = payload["fundingId"]
            enrolled = source.get(key)
            if enrolled is not None:
                item, session = enrolled
                player = item["playerId"]
                if session in ended_sessions or key in active[session] or player not in roster[session]:
                    yield ("V3", "DBI-12", "funding_outside_effective_session", key)
                if key in participant_by_funding and participant_by_funding[key] != roster[session].get(player):
                    yield ("V3", "DBI-12", "funding_proof_participant_history", key)
                if item["type"] == "OPENING" and any(
                    earlier["playerId"] == player and earlier["type"] == "OPENING" for earlier in active[session].values()
                ):
                    yield ("V4", "funding_opening_twice_for_selected_player", key)
                active[session][key] = item
        elif action in CLOSING_ACTIONS:
            session, _, _ = scope_of(payload)
            for closure in payload["fundingClosures"]:
                active[session].pop(closure["fundingId"], None)
            if action == "SESSION_PLAYER_REMOVED":
                roster[session].pop(payload["playerId"], None)
            else:
                ended_sessions.add(session)
        elif action in {"SESSION_SETTLED", "CORRECTION_COMMITTED"}:
            ref = payload["revision"] if action == "SESSION_SETTLED" else payload["newRevision"]
            revision = index["gameRevisions"].get(ref["revisionId"])
            if not revision or revision["snapshot"]["origin"] != "OPERATIONAL":
                continue
            image = revision["snapshot"]
            session = image["sessionId"]
            actual = {row["fundingId"]: row for row in image["fundingEvents"]}
            if action == "SESSION_SETTLED":
                if actual != active[session]:
                    yield ("V4", "settlement_effective_funding_projection", revision["id"])
                ended_sessions.add(session)
            else:
                previous = snapshots.get(revision["previousRevisionId"], {})
                for key, row in actual.items():
                    provenance = row["provenance"]
                    if key in previous:
                        if row != previous[key]:
                            yield ("V4", "funding_retained_id_mutated", key)
                        continue
                    if provenance["kind"] != "CORRECTED" or key in source or key in seen_corrections:
                        yield ("V3", "DBI-12", "funding_correction_id_reused_or_resurrected", key)
                        continue
                    seen_corrections[key] = revision["id"]
                    predecessor = provenance["previousFundingId"]
                    if predecessor is not None and (predecessor not in previous or predecessor in actual
                        or previous[predecessor]["playerId"] != row["playerId"]
                        or previous[predecessor]["type"] != row["type"]):
                        yield ("V3", "DBI-12", "funding_correction_predecessor", key)
                    physical = provenance["physicalIntentId"]
                    linked_physical = any(
                        index["ledgerTransactions"].get(tx, {}).get("cashEffectType") in {"CASH_IN", "CASH_OUT"}
                        and index["ledgerTransactions"][tx]["businessRevision"] == event["businessRevision"]
                        for tx in row["transactionIds"]
                    )
                    if (provenance["previousRevisionId"] != revision["previousRevisionId"]
                        or provenance["correctionBatchId"] != payload["correctionBatchId"]
                        or physical not in (None, event["operationIntentId"])
                        or linked_physical and physical is None
                        or not provenance["evidence"]):
                        yield ("V3", "DBI-12", "funding_correction_provenance", key)
                    yield from corrected_evidence_errors(row, image, index)
            snapshots[revision["id"]] = actual
            denominations = {row["colorId"]: row["denominationCents"] for row in image["chipSet"]["colors"]}
            for row in actual.values():
                yield from (("V4", err, row["fundingId"]) for err in financial_errors(row, denominations))


def corrected_evidence_errors(funding, snapshot, index):
    provenance = funding["provenance"]
    key = funding["fundingId"]
    for evidence in provenance["evidence"]:
        if evidence["kind"] == "INTERNAL":
            ref = evidence["reference"]
            if not reference_exists(ref, index):
                yield ("V3", "DBI-12", "funding_correction_evidence_reference", key)
                continue
            table = EVIDENCE_TABLES.get(ref["kind"], "operationIntents")
            record = index[table][ref.get("id", ref.get("intentId"))]
            if ((record.get("sessionId") is not None and record["sessionId"] != snapshot["sessionId"])
                or (record.get("gameId") is not None and record["gameId"] != snapshot["gameId"])
                or (record.get("playerId") is not None and record["playerId"] != funding["playerId"])):
                yield ("V3", "DBI-12", "funding_correction_evidence_scope", key)
            continue
        statement = evidence["statement"]
        if (statement["scope"] != "FUNDING_RECONSTRUCTION" or statement["gameId"] != snapshot["gameId"]
            or statement["playerId"] != funding["playerId"] or statement["baseRevisionId"] != provenance["previousRevisionId"]
            or statement["previousFundingId"] != provenance["previousFundingId"]):
            yield ("V3", "DBI-12", "funding_correction_statement_scope", key)
            continue
        if (amounts(statement) != amounts(funding) or statement["fundingType"] != funding["type"]
            or statement["actualConfirmedAt"] != funding["confirmedAt"]
            or sorted(statement["issuedChips"], key=lambda row: row["colorId"]) != sorted(funding["issuedChips"], key=lambda row: row["colorId"])):
            yield ("V4", "funding_correction_statement_values", key)
