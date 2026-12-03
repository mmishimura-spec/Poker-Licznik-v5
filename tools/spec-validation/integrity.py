"""Read-only validation of retained data and same-transaction write witnesses."""

from collections import Counter, defaultdict
from hashlib import sha256

from capacity import compact, parse_strict
from raw_records import check_received_records
from schemas import SAFE, validator

PLAN_FIELDS = ("operationType", "sessionId", "playerId", "amountCents", "plan", "payload")
DRAFT_SAVES = {"DRAFT_SAVE_PREPARATION", "DRAFT_SAVE_COUNTING", "DRAFT_SAVE_CORRECTION"}


def canonical(value):
    """JCS object ordering and JSON tokens for the versioned specification data."""
    if isinstance(value, dict):
        keys = sorted(value, key=lambda key: key.encode("utf-16-be"))
        return "{" + ",".join(compact(key) + ":" + canonical(value[key]) for key in keys) + "}"
    if isinstance(value, list):
        return "[" + ",".join(map(canonical, value)) + "]"
    if type(value) is int and abs(value) > SAFE:
        raise ValueError("UNSAFE_INTEGER")
    return compact(value)


def domain_hash(domain, projection):
    return sha256(f"PL5:{domain}:1\n{canonical(projection)}".encode("utf-8")).hexdigest()


def plan_hash(intent):
    return domain_hash("OPERATION_PLAN", {key: intent[key] for key in PLAN_FIELDS})


def startup_errors(raw, local, environment, *, verified=None):
    from domain import check_database

    try:
        data = parse_strict(raw)
        check_received_records(raw, wrapped=False)
    except ValueError:
        yield ("V0", "invalid_input")
        return
    yield from check_database(data, local=local, verified=verified)
    if isinstance(data, dict) and isinstance(data.get("metadata"), list):
        for root in data["metadata"]:
            if isinstance(root, dict) and "environment" in root and root["environment"] != environment:
                yield ("V6", "DBI-26")


def same_branch_write_errors(command, root, local):
    """Pure V5 oracle for ordinary commands with their persisted pre-image."""
    if not validator("CommandEnvelopeV1").is_valid(command) or "expectedLocalRevision" in command:
        yield "command_structure_or_bootstrap"
        return
    if not validator("metadata").is_valid(root) or not validator("InstallationAuthorityRecordV1").is_valid(local):
        yield "authority_structure"
        return
    from authority import local_errors, root_errors
    from versions import gate_error

    yield from root_errors(root)
    yield from local_errors(local)
    if gate_error("RootRecord", root):
        yield "unknown_schema"
    if root["authorityStatus"] == "RETIRED" or local["context"]["authorityStatus"] == "RETIRED":
        yield "DBI-25"
    if root["authorityStatus"] != "ACTIVE" or root["transition"] or local["transition"]:
        yield "authority_not_active"
    if any(root.get(key) != value for key, value in local["context"].items()):
        yield "root_local_conflict"
    authority = command["authority"]
    if authority["dataGenerationId"] != root["dataGenerationId"]:
        yield "NC-I19"
    if authority["environment"] != root["environment"]:
        yield "DBI-26"
    if any(authority[key] != root[key] for key in ("databaseId", "installationId", "authorityEpoch")):
        yield "authority_context"
    if authority["fencingToken"] != root["writerFencingToken"]:
        yield "authority_fence"


def ordinary_request(command, data, local):
    """Compare an ordinary ACTIVE request with its CAS image or existing receipt."""
    roots = data["metadata"]
    if len(roots) != 1:
        return "REJECTED", ("DBI-01",)
    root = roots[0]
    errors = tuple(same_branch_write_errors(command, root, local))
    if errors:
        return "REJECTED", errors

    payload = command["payload"]
    kind = payload["type"]
    revisions = command["revisions"]
    draft = next((row for row in data["gameDrafts"] if row["draftId"] == revisions["expectedDraftId"]), None)
    intent = next((row for row in data["operationIntents"] if row["id"] == payload.get("intentId")), None)
    player = next((row for row in data["players"] if row["id"] == payload.get("playerId")), None)
    setting = next((row for row in data["settings"] if row["key"] == payload.get("key")), None)
    from audit import receipt_errors

    audit = {event["id"]: event for event in data["auditEvents"]}
    scope = f"G:{root['installationId']}:{root['dataGenerationId']}"
    candidates = [
        event for event in data["auditEvents"] if event.get("requestScope") == scope
        and event.get("requestKey") == command["idempotencyKey"]
    ]
    if candidates:
        if len(candidates) != 1:
            return "REJECTED", ("receipt_integrity",)
        event = candidates[0]
        if (event["databaseId"] != root["databaseId"] or event["authorityEpoch"] != root["authorityEpoch"]
            or not validator("auditEvents").is_valid(event) or tuple(receipt_errors(event, audit))):
            return "REJECTED", ("receipt_integrity",)
        receipt = event["receipt"]
        if receipt["kind"] != "STANDARD":
            return "REJECTED", ("receipt_integrity",)
        if (receipt["commandHash"], receipt["commandId"]) != (command["commandHash"], command["commandId"]):
            return "REJECTED", ("idempotency_conflict",)
        outcome = receipt["outcome"]
        if outcome["kind"] == "RECOVERY_REQUIRED":
            return "RECOVERY_REQUIRED", outcome["error"]
        if outcome["kind"] == "PROCESS_FAILED":
            return "REJECTED", outcome["error"]
        return "ALREADY_COMMITTED", event["id"]

    last = None
    if kind in DRAFT_SAVES | {"ALLOCATION_ACCEPT"} and draft is not None:
        last = draft["lastWrite"]
    elif kind in {"COUNTING_RETURN_TO_PLAY", "COMPLETED_RETURN_READY"}:
        last = root["lastWrite"]
    elif kind == "SETTING_CHANGE" and setting is not None:
        last = setting["lastWrite"]
    if last and last["commandId"] == command["commandId"]:
        if last["commandHash"] != command["commandHash"]:
            return "REJECTED", ("idempotency_conflict",)
        return "ALREADY_COMMITTED", last["committedRevision"]

    cas = (
        (revisions["expectedBusinessRevision"], root["businessRevision"]),
        (revisions["expectedDraftRevision"], draft["draftRevision"] if draft else None),
        (revisions["expectedIntentRevision"], intent["intentRevision"] if intent else None),
        (payload.get("expectedPlayerRevision"), player["revision"] if player else None),
        (payload.get("expectedSettingRevision"), setting["revision"] if setting else None),
    )
    if (revisions["expectedDraftId"] is not None and draft is None
        or kind in DRAFT_SAVES | {"ALLOCATION_ACCEPT"} and draft is None
        or payload.get("intentId") is not None and intent is None
        or any(expected is not None and expected != actual for expected, actual in cas)
        or payload.get("intentId") is not None and revisions["expectedIntentRevision"] is None):
        return "REJECTED", ("revision_conflict",)
    if draft and (payload.get("gameId") not in (None, draft["gameId"])
                  or payload.get("sessionId") is not None and not any(
                      game["id"] == draft["gameId"] and game["sessionId"] == payload["sessionId"]
                      for game in data["games"]
                  )):
        return "REJECTED", ("draft_scope",)
    if kind == "GAME_SETTLEMENT":
        errors = tuple(settlement_request_errors(payload, data))
        if errors:
            return "REJECTED", errors
    return "CAS_MATCHED", ()


def settlement_request_errors(payload, data):
    session = payload["sessionId"]
    game = next((row for row in data["games"] if row["sessionId"] == session), None)
    pool = next((row for row in data["accounts"] if row["type"] == "GAME_POOL" and row["ownerId"] == session), None)
    if game is None or game["status"] != "COUNTING" or not game["chipSetSnapshot"] or pool is None:
        yield "settlement_preimage"
        return
    selected = {row["id"] for row in data["gameParticipants"] if row["gameId"] == game["id"] and row["status"] == "SELECTED"}
    count_ids = [row["participantId"] for row in payload["counts"]]
    if len(count_ids) != len(selected) or set(count_ids) != selected or not 2 <= len(selected) <= 12:
        yield "DBI-24"
    denominations = {color["colorId"]: color["denominationCents"] for color in game["chipSetSnapshot"]["colors"]
                     if color["status"] == "ACTIVE"}
    yield from settlement_image_errors([row["counts"] for row in payload["counts"]], data["chipMovements"],
                                       data["ledgerEntries"], pool["id"], session, denominations)


def draft_write_errors(before, after):
    """Autosave modifies a draft and recovery bookkeeping only (DEC-526)."""
    if before.keys() != after.keys() or any(
        before[key] != after[key] for key in before.keys() - {"gameDrafts", "metadata"}
    ):
        yield "NC-I13"
    if len(before["metadata"]) != 1 or len(after["metadata"]) != 1:
        yield "NC-I13"
        return
    left, right = before["metadata"][0], after["metadata"][0]
    if len(before["gameDrafts"]) != 1 or len(after["gameDrafts"]) != 1:
        yield "NC-I13"
        return
    old_draft, new_draft = before["gameDrafts"][0], after["gameDrafts"][0]
    if (new_draft["draftRevision"] != old_draft["draftRevision"] + 1
        or any(old_draft[key] != new_draft[key] for key in ("draftId", "gameId", "state", "baseGameRevisionId"))
        or right["activeDraftId"] != new_draft["draftId"]):
        yield "NC-I13"
    exempt = {"recoveryRevision", "technicalRevision", "lastTechnicalCommitAt"}
    if (right["technicalRevision"] != left["technicalRevision"] + 1
        or right["recoveryRevision"] != left["recoveryRevision"] + 1
        or {key: value for key, value in left.items() if key not in exempt}
        != {key: value for key, value in right.items() if key not in exempt}):
        yield "NC-I13"


def audit_continuity_errors(events, root):
    """Audit ordinals are dense inside a commit. Technical-only gaps are legal."""
    commits = defaultdict(list)
    for event in events:
        commits[event["technicalRevision"]].append(event)
        if (event["databaseId"] != root["databaseId"] or event["businessRevision"] > root["businessRevision"]
            or not event["businessRevision"] <= event["technicalRevision"] <= root["technicalRevision"]):
            yield ("DBI-29", "outside_retained_branch", event["id"])
    previous_business = 0
    for revision, batch in sorted(commits.items()):
        if sorted(row["sequenceInCommit"] for row in batch) != list(range(len(batch))):
            yield ("DBI-29", "sequence_in_commit", revision)
        bindings = {(row["installationId"], row["dataGenerationId"], row["authorityEpoch"],
                     row["businessRevision"]) for row in batch}
        business = batch[0]["businessRevision"]
        if len(bindings) != 1 or business < previous_business:
            yield ("DBI-29", "inconsistent_commit", revision)
        previous_business = business


def snapshot_projection_errors(snapshot):
    """Check exact recorded values and explicit knowledge flags, independently of hashes."""
    known_fields = {
        "openingKnown": "openingContributionCents", "rebuyKnown": "rebuyContributionCents",
        "totalContributionKnown": "totalContributionCents", "finalValueKnown": "finalValueCents",
        "finalChipsKnown": "finalChips", "netResultKnown": "netResultCents",
    }
    participants = snapshot["participants"]
    operational = snapshot["origin"] == "OPERATIONAL"
    verification = snapshot["verification"]
    expected_source = "OPERATIONAL_LEDGER" if operational else "HISTORICAL_MANUAL"
    if verification["source"] != expected_source:
        yield "snapshot_verification_source"
    if verification["status"] == "VERIFIED" and verification["verifiedAt"] is None:
        yield "snapshot_verification_time"
    if operational and verification["status"] != "VERIFIED":
        yield "operational_snapshot_not_verified"
    if not operational:
        yield from historical_statement_errors(snapshot)
    chip_set = snapshot["chipSet"]
    denominations = {color["colorId"]: color["denominationCents"] for color in chip_set["colors"]
                     if color["status"] == "ACTIVE"} if chip_set else {}
    for row in participants:
        flags = row["dataCompleteness"]
        if any(flags[flag] != (row[field] is not None) for flag, field in known_fields.items()):
            yield "DBI-27"
        opening, rebuy, total, final, net = (row[field] for field in (
            "openingContributionCents", "rebuyContributionCents", "totalContributionCents", "finalValueCents", "netResultCents"
        ))
        if all(value is not None for value in (opening, rebuy, total)) and opening + rebuy != total:
            yield "snapshot_contribution"
        if all(value is not None for value in (total, final, net)) and final - total != net:
            yield "snapshot_net_result"
        if operational:
            counts = {count["colorId"]: count["quantity"] for count in row["finalChips"]}
            if not all(flags.values()) or set(counts) != set(denominations) or len(counts) != len(row["finalChips"]):
                yield "DBI-24"
            elif sum(counts[color] * denominations[color] for color in counts) != final:
                yield "DBI-24"
        elif net is not None:
            balances = row["historicalBalances"]
            if balances["closingBalanceCents"] - balances["openingBalanceCents"] != net:
                yield "snapshot_historical_net_result"
    totals = snapshot["totals"]
    if totals["participantCount"] != len(participants):
        yield "snapshot_participant_count"
    for field in totals.keys() - {"participantCount"}:
        values = [row[field] for row in participants]
        calculated = sum(values) if all(value is not None for value in values) else None
        if totals[field] != calculated:
            yield "snapshot_totals"
    if operational and totals["netResultCents"] != 0:
        yield "DBI-24"


def historical_statement_errors(snapshot):
    """Check DEC-542 manual financial claims against raw retained participant data."""
    people = {row["playerId"]: row for row in snapshot["participants"]}
    verification = snapshot["verification"]
    for evidence in verification["evidenceItems"]:
        if evidence["kind"] != "MANUAL":
            continue
        statement = evidence["statement"]
        person = people.get(statement.get("playerId"))
        if statement["scope"] != "HISTORICAL_RESULT" or statement["gameId"] != snapshot["gameId"] or person is None:
            yield "historical_statement_scope"
            continue

        opening = statement["openingBalanceCents"]
        closing = statement["closingBalanceCents"]
        net = statement["confirmedNetCents"]
        amounts = person["historicalBalances"]
        if (opening, closing, net) != (amounts["openingBalanceCents"], amounts["closingBalanceCents"], closing - opening):
            yield "historical_statement_balances"
        if person["netResultCents"] != net:
            yield "historical_statement_net"
        if statement["openingMeaning"] == "TOTAL_GAME_CONTRIBUTION" and person["totalContributionCents"] != opening:
            yield "historical_statement_total_contribution"
        if statement["closingMeaning"] == "FINAL_CHIP_VALUE" and person["finalValueCents"] != closing:
            yield "historical_statement_final_value"
        for field in ("openingContributionCents", "rebuyContributionCents", "totalContributionCents", "finalValueCents", "rebuyCount"):
            asserted = statement["known" + field[0].upper() + field[1:]]
            if asserted is not None and asserted != person[field]:
                yield "historical_statement_known_amount"
    if verification["status"] == "VERIFIED":
        if not people or any(row["netResultCents"] is None for row in people.values()) or not verification["evidenceItems"]:
            yield "historical_verification_without_evidence"
        if sum(row["netResultCents"] or 0 for row in people.values()) != 0 and not verification["reason"]:
            yield "historical_verification_without_discrepancy_explanation"


def settlement_image_errors(counts, movements, entries, pool_id, session_id, denominations):
    """Compare final counts with journals in the approved pre-settlement image."""
    from domain import settlement_errors

    expected = Counter(dict.fromkeys(denominations, 0))
    for move in movements:
        if move["sessionId"] == session_id:
            color = move["chipColorId"]
            delta = int(move["destination"] == "IN_GAME") - int(move["source"] == "IN_GAME")
            if delta:
                expected[color] += delta * move["quantity"]
    counted = Counter(dict.fromkeys(denominations, 0))
    for participant in counts:
        if {row["colorId"] for row in participant} != denominations.keys() or len(participant) != len(denominations):
            yield "DBI-24"
        counted.update({row["colorId"]: row["quantity"] for row in participant})
    pool = -sum(entry["signedAmountCents"] for entry in entries if entry["accountId"] == pool_id)
    yield from settlement_errors(dict(counted), dict(expected), denominations, pool)


def retained_settlement_errors(data, indexes):
    """Reconstruct the initial settlement cut, including approved recovery postings."""
    pools = {row["ownerId"]: row for row in data["accounts"] if row["type"] == "GAME_POOL"}
    movements_by_session = defaultdict(list)
    entries_by_account = defaultdict(list)
    for row in data["chipMovements"]:
        if row["sessionId"] in pools:
            movements_by_session[row["sessionId"]].append(row)
    pool_ids = {row["id"] for row in pools.values()}
    for row in data["ledgerEntries"]:
        if row["accountId"] in pool_ids:
            entries_by_account[row["accountId"]].append(row)
    for event in data["auditEvents"]:
        payload = event["payload"]
        if payload["action"] != "SESSION_SETTLED":
            continue
        reference = payload["revision"]
        revision = indexes["gameRevisions"].get(reference["revisionId"])
        session = payload["session"]["sessionId"]
        pool = pools.get(session)
        if revision is None or pool is None:
            yield ("DBI-12", "settlement_history", event["id"])
            continue
        snapshot = revision["snapshot"]
        if (snapshot["origin"] != "OPERATIONAL" or snapshot["sessionId"] != session
            or revision["revisionType"] != "INITIAL" or reference["snapshotHash"] != revision["snapshotHash"]
            or reference["revisionNumber"] != revision["revisionNumber"]):
            yield ("DBI-24", "settlement_revision", event["id"])
            continue
        boundary = event["businessRevision"]
        entries = []
        for entry in entries_by_account[pool["id"]]:
            transaction = indexes["ledgerTransactions"].get(entry["transactionId"])
            if transaction is None or transaction["businessRevision"] > boundary:
                continue
            if transaction["businessRevision"] != boundary or transaction["type"] != "GAME_SETTLEMENT":
                entries.append(entry)
        movements = [row for row in movements_by_session[session] if row["businessRevision"] <= boundary
                     and not (row["businessRevision"] == boundary and row["type"] == "SETTLEMENT_RETURN")]
        denominations = {color["colorId"]: color["denominationCents"] for color in snapshot["chipSet"]["colors"]
                         if color["status"] == "ACTIVE"}
        counts = [row["finalChips"] for row in snapshot["participants"]]
        for error in settlement_image_errors(counts, movements, entries, pool["id"], session, denominations):
            yield (error, "settlement_cut", event["id"])
