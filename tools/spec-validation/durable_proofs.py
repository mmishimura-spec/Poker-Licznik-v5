"""DEC-556–558. Retained links are validated without a process-local witness."""

from collections import Counter, defaultdict

from funding import reference_exists
from recovery_history import observation_scopes

EXCHANGE_EDGES = {("AVAILABLE", "IN_GAME"), ("IN_GAME", "AVAILABLE")}
OBSERVATION_ACTIONS = {
    "INTENT_PHYSICAL_CONFIRMED",
    "RECOVERY_OBSERVATION_RECORDED", "RECOVERY_STEP_CONFIRMED",
}
TERMINAL_ACTIONS = {"INTENT_COMMITTED", "INTENT_RESOLVED_PARTIAL", "INTENT_CANCELLED"}


def funding_source_errors(data, index):
    consumed = set()
    for control in data["cashReconciliations"]:
        for batch in control["resolutionEvidence"]:
            batch_id = batch["batchId"]
            if not (batch["fundingEvents"] or batch["fundingProofs"] or batch["fundingBindings"] or batch["fundingSessionId"] is not None):
                if "fundingFactSources" in batch:
                    yield ("V2", "DBI-12", "B03", "funding_sources_outside_reconstruction", batch_id)
                continue
            bindings = {row["proofIndex"]: row["fundingId"] for row in batch["fundingBindings"]}
            required = Counter(
                (fact, bindings.get(i))
                for i, proof in enumerate(batch["fundingProofs"])
                for fact in proof["receivedFactIds"] + proof["returnedFactIds"]
            )
            sources = batch.get("fundingFactSources", ())
            actual = Counter((row["factId"], row["fundingId"]) for row in sources)
            if actual != required or any(count != 1 for count in required.values()):
                yield ("V3", "DBI-12", "B03", "durable_funding_source_coverage", batch_id)
            fact_ids = {row["factId"] for row in batch["facts"]}
            if not sources and not required:
                yield ("V6", "DBI-12", "B03", "durable_funding_source_required", batch_id)
            for link in sources:
                source = link["source"]
                key = (tuple(sorted((name, value.lower()) for name, value in source.items())), link["sourceFactId"].lower())
                if key in consumed:
                    yield ("V3", "DBI-12", "B03", "durable_funding_source_reused", batch_id)
                consumed.add(key)
                if link["factId"] not in fact_ids or not reference_exists(source, index):
                    yield ("V3", "DBI-12", "B03", "durable_funding_source_reference", batch_id)
                # No approved source kind or verification rule distinguishes
                # a physical event from a record that merely refers to it.
                yield ("V6", "DBI-12", "B03", "durable_funding_source_trust_unapproved", batch_id)


def observation_receipts(events):
    result = Counter()
    terminal = {}
    for event in events:
        payload = event["payload"]
        action = payload["action"]
        identity = payload.get("intentId")
        if action in TERMINAL_ACTIONS:
            terminal[identity] = event["technicalRevision"]
        if action not in OBSERVATION_ACTIONS or payload.get("observationId") is None:
            continue
        receipt = event["receipt"]
        if (event["operationIntentId"] != identity or receipt is None or receipt["kind"] != "STANDARD"
            or receipt["intentId"] != identity
            or (receipt["phase"], receipt["outcome"]["kind"]) not in {
                ("NON_PHYSICAL", "COMMITTED"), ("PHYSICAL_CONFIRMED", "COMMITTED"),
                ("PREPARED", "RECOVERY_REQUIRED"),
            }):
            continue
        step = payload.get("stepId", "STEP" if payload.get("scope") == "STEP" else None)
        result[identity, step, payload["observationId"], event["dataGenerationId"], event["technicalRevision"]] += 1
    return result, terminal


def retained_exchange_boundaries(data):
    """Report bad claims and return source-backed groups for terminal validation."""
    receipts, terminals = observation_receipts(data["auditEvents"])
    all_boundaries = {}
    for intent in data["operationIntents"]:
        identity = intent["id"]
        proof = intent["resolutionEvidence"]
        groups = defaultdict(set)
        declared = proof.get("exchangeIds", ()) if proof is not None else ()
        requested = {key.lower() for key in declared}
        selected = {(row["scope"].get("stepId"), row["observationId"])
                    for row in proof["selectedObservations"]} if proof is not None else set()
        for step, observations in observation_scopes(intent).items():
            for observation in observations:
                boundaries = observation.get("exchangeBoundaries", ())
                if not boundaries:
                    continue
                observation_id = observation["observationId"]
                context = identity, step, observation_id, observation["dataGenerationId"], observation["technicalRevision"]
                is_selected = (step, observation_id) in selected
                generic_step = (identity, "STEP", *context[2:])
                receipt_count = receipts[context] + (receipts[generic_step] if step is not None else 0)
                if (receipt_count != 1 or not observation["confirmedByOperator"]
                    or observation["effect"] not in {"FULL", "PARTIAL"}
                    or (is_selected and terminals.get(identity, 0) <= observation["technicalRevision"])):
                    yield ("V3", "DBI-12", "B05", "durable_exchange_observation_receipt", identity, observation_id)
                    continue
                facts = {row["observationMovementId"]: row for row in observation["chipMovements"] or ()}
                seen_ids, seen_facts = set(), set()
                for group in boundaries:
                    group_id = group["exchangeId"].lower()
                    members = set(group["movementIds"])
                    if (group_id in seen_ids or seen_facts & members or not members <= facts.keys()
                        or any((facts[key]["source"], facts[key]["destination"]) not in EXCHANGE_EDGES for key in members)):
                        yield ("V3", "DBI-12", "B05", "durable_exchange_fact_membership", identity, observation_id)
                        continue
                    seen_ids.add(group_id)
                    seen_facts.update(members)
                    if is_selected:
                        groups[group_id].update((observation_id, key) for key in members)
        if groups.keys() != requested or len(requested) != len(declared):
            yield ("V3", "DBI-12", "B05", "durable_exchange_selection", identity)
        elif requested:
            all_boundaries[identity] = list(groups.values())
    return all_boundaries


def exchange_admission_errors(before, after):
    """A terminal command consumes already stored observations, never a new grouping."""
    previous = {row["id"]: row for row in before["operationIntents"]}
    for intent in after["operationIntents"]:
        proof = intent["resolutionEvidence"]
        if not proof or not proof.get("exchangeIds"):
            continue
        prior = previous.get(intent["id"])
        scopes = observation_scopes(prior) if prior else {}
        for step, observations in observation_scopes(intent).items():
            old = {row["observationId"]: row for row in scopes.get(step, ())}
            selected = {
                row["observationId"] for row in proof["selectedObservations"] if row["scope"].get("stepId") == step
            }
            if any(row["observationId"] in selected and row.get("exchangeBoundaries")
                   and old.get(row["observationId"]) != row for row in observations):
                yield ("V5", "DBI-12", "B05", "exchange_observation_not_previously_stored", intent["id"])
