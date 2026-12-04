"""DEC-561 specification model. The adapter supplies a held lock and atomic CAS."""

from contextlib import contextmanager
from copy import deepcopy
from dataclasses import dataclass
from threading import Lock

from audit import receipt_errors
from backup_evidence import matches_verified_receipt, read_import_source, verified_copy
from backup_policy import BACKUP_BINDING_FIELDS
from capacity import CapacityResult, Version
from domain import check_database
from integrity import domain_hash, same_branch_write_errors
from recovery_history import restore_funding_witness_errors
from schemas import SAFE, validator
from standard_controls import standard_control_errors

STAGES = ("root_prepared", "local_prepared", "main_committed", "local_committed", "final")
REVISIONS = ("businessRevision", "recoveryRevision", "technicalRevision")
IDENTITY = ("commandId", "commandKey", "commandHash")


class Gate:
    """Exclusive test gateway for Web Locks. There is deliberately no fallback."""
    def __init__(self, *, available=True):
        self.available = available
        self.lock = Lock()
        self.token = None

    @contextmanager
    def hold(self):
        demand(self.available and self.lock.acquire(blocking=False), "web_lock_required")
        self.token = object()
        try:
            yield self.token
        finally:
            self.token = None
            self.lock.release()

    def check(self, token):
        demand(self.available and self.token is not None and token is self.token, "web_lock_required")


def demand(ok, reason):
    if not ok:
        raise ValueError(reason)


@dataclass(frozen=True)
class Cut:
    main: dict
    local: dict

    @property
    def root(self):
        return next(iter(self.main["metadata"]), None)

    def stamp(self):
        context = self.local["context"]
        root = self.root
        if root is None:
            return (Version(None, 0, 0, 0), context["authorityEpoch"], 0, self.local["revision"], context["installationId"])
        return (Version(root["dataGenerationId"], *(root[field] for field in REVISIONS)),
                root["authorityEpoch"], root["writerFencingToken"], self.local["revision"], root["installationId"])


@dataclass(frozen=True)
class Proposal:
    command: dict
    binding: dict
    main_image: dict
    source_path: object
    protected_path: object
    final_event_id: str
    started_event_id: str

    @property
    def activation(self):
        return self.command["payload"]["type"] == "TRANSFER_ACTIVATE"

    def capacity_identity(self):
        file_sizes = []
        for path in (self.source_path, self.protected_path):
            try:
                file_sizes.append(path.stat().st_size if path is not None else None)
            except FileNotFoundError:
                file_sizes.append(None)
        return domain_hash("IMPORT_MODEL_PLAN", {"binding": self.binding, "main": self.main_image, "files": file_sizes,
                                                  "final": self.final_event_id, "started": self.started_event_id})

    @property
    def mode(self):
        payload = self.command["payload"]
        return "EMERGENCY" if payload["type"] == "EMERGENCY_TAKEOVER" else payload.get("mode")


@dataclass(frozen=True)
class ImportQuote:
    stamp: tuple
    plan: str
    result: CapacityResult


def model_command_hash(command):
    """Deterministic SHA-256 over this model's validated request projection."""
    return domain_hash("COMMAND", {key: value for key, value in command.items() if key != "commandHash"})


def _identity(command):
    return {name: command[key] for name, key in zip(IDENTITY, ("commandId", "idempotencyKey", "commandHash"), strict=True)}


def _scope(installation, generation):
    return f"G:{installation}:{generation}" if generation is not None else f"B:{installation}"


def _validate(cut):
    issues = tuple(check_database(cut.main, local=cut.local))
    demand(not issues, issues)


def _events(cut, binding):
    result = {}
    audit = {row["id"]: row for row in cut.main["auditEvents"]}
    scope = _scope(binding["from"]["installationId"], binding["from"]["dataGenerationId"])
    for row in audit.values():
        stage = row.get("transitionIndexStage")
        if row.get("requestScope") == scope and row.get("requestKey") == binding["commandKey"]:
            demand(row.get("transitionIndexId") == binding["transitionId"] and stage == "MAIN_COMMITTED",
                   "request_key_conflict")
        if row.get("transitionIndexId") != binding["transitionId"]:
            continue
        receipt = row["receipt"]
        demand(stage not in result and all(receipt[key] == binding[key] for key in IDENTITY)
               and receipt["requestInstallationId"] == binding["from"]["installationId"]
               and receipt["requestGenerationId"] == binding["from"]["dataGenerationId"]
               and receipt["committedGenerationId"] == binding["to"]["dataGenerationId"]
               and not tuple(receipt_errors(row, audit)), "transition_receipt_conflict")
        result[stage] = row
    return result


def _step(cut, binding, events):
    root, local = cut.root, cut.local
    active = root["transition"] if root else None
    local_binding = local["transition"]
    if active:
        demand(active["binding"] == binding and local_binding in (None, binding), "conflicting_transition")
        if active["phase"] == "PREPARED":
            demand(not events and local["context"] == binding["from"], "invalid_prepared")
            return "local_prepared" if local_binding is None else "main_committed"
        demand(set(events) == {"MAIN_COMMITTED"}, "main_receipt_required")
        if local_binding == binding and local["context"] == binding["from"]:
            return "local_committed"
        demand(local_binding is None and local["context"] == binding["to"]
               and local["lastCompletedTransitionId"] == binding["transitionId"], "local_completion_required")
        return "final"
    if events:
        demand(set(events) == {"MAIN_COMMITTED", "FINAL"} and local_binding is None
               and local["context"] == binding["to"] and local["lastCompletedTransitionId"] == binding["transitionId"],
               "historical_result_unavailable")
        return "read_final"
    demand(local["context"] == binding["from"], "stale_authority")
    if root is None:
        demand(local_binding in (None, binding), "conflicting_transition")
        return "local_prepared" if local_binding is None else "main_committed"
    demand(local_binding is None, "conflicting_transition")
    return "root_prepared"


def _request_binding(proposal):
    command, binding, mode = proposal.command, proposal.binding, proposal.mode
    demand(validator("CommandEnvelopeV1").is_valid(command) and (
        command["payload"]["type"], mode) in {("RESTORE", "STANDARD"), ("RESTORE", "TRANSFER"),
                                             ("EMERGENCY_TAKEOVER", "EMERGENCY"),
                                             ("TRANSFER_ACTIVATE", "STANDARD")}, "invalid_import_command")
    demand(validator("TransitionBinding").is_valid(binding) and _identity(command) == {key: binding[key] for key in IDENTITY},
           "invalid_transition_binding")
    kind = "ACTIVATE" if proposal.activation else {"EMERGENCY": "EMERGENCY"}.get(mode, "RESTORE")
    demand(binding["kind"] == kind, "invalid_transition_kind")
    demand(command["commandHash"] == model_command_hash(command), "invalid_command_hash")


def _authorize_entry(cut, proposal):
    command, binding, mode = proposal.command, proposal.binding, proposal.mode
    root, local = cut.root, cut.local
    source = local["context"]
    if proposal.activation:
        demand(root is not None and source["authorityStatus"] == "RECOVERY_PENDING"
               and binding["to"] == {**source, "authorityStatus": "ACTIVE", "recoveryAuthorityBinding": None}
               and binding["protectedBranch"] is None and binding["acceptedLocalRevision"] is None,
               "activation_authority")
        authority = command["authority"]
        demand(all(root.get(key) == value for key, value in authority.items() if key != "fencingToken")
               and authority["fencingToken"] == root["writerFencingToken"]
               and command["revisions"]["expectedBusinessRevision"] == root["businessRevision"], "activation_cas")
        issues = tuple(standard_control_errors(cut, command["payload"], binding))
        demand(not issues, issues)
        return
    if root is None:
        demand(source["authorityStatus"] == "UNASSIGNED" and command.get("expectedLocalRevision") == local["revision"]
               and binding["acceptedLocalRevision"] == local["revision"] and binding["protectedBranch"] is None
               and proposal.protected_path is None
               and all(source.get(key) == value for key, value in command["authority"].items()), "bootstrap_cas")
    else:
        demand(binding["acceptedLocalRevision"] is None and "expectedLocalRevision" not in command, "invalid_active_request")
        # Ordinary authorization rejects non-ACTIVE. Explicit takeover has its own gate.
        if source["authorityStatus"] == "ACTIVE":
            issues = tuple(same_branch_write_errors(command, root, local))
            demand(not issues, issues)
        else:
            demand(mode == "EMERGENCY" and source["authorityStatus"] == "RETIRED"
                   and all(root.get(key) == value for key, value in command["authority"].items()), "authority_denied")
        demand(command["revisions"]["expectedBusinessRevision"] == root["businessRevision"], "stale_business_revision")
        demand(all(root[key] is None for key in ("activeOperationIntentId", "pendingMigrationId", "appProcess"))
               and not root["safetyGates"]["locks"]
               and not any(row["status"] in {"PENDING", "MISMATCH"} for name in ("cashReconciliations", "chipInventories")
                           for row in cut.main[name]), "destination_unresolved")


def _source(cut, proposal, supported):
    binding, payload = proposal.binding, proposal.command["payload"]
    image, digest = read_import_source(proposal.source_path.read_bytes(), proposal.mode, supported, cut.local["context"]["environment"])
    origin, target = image["data"]["metadata"][0], binding["to"]
    demand((payload["backupId"], payload["checksum"]) == (image["backupId"], digest)
           == (binding["sourceBackupId"], binding["frozenChecksum"]), "import_source_binding")
    demand(target["installationId"] == binding["from"]["installationId"] and target["databaseId"] == image["databaseId"]
           and target["environment"] == image["environment"] and target["authorityStatus"] == "RECOVERY_PENDING"
           and target["dataGenerationId"] not in {image["dataGenerationId"], binding["from"]["dataGenerationId"]}
           and target["authorityEpoch"] > max(binding["from"]["authorityEpoch"], origin["authorityEpoch"]),
           "import_target_authority")
    demand((target["dataGenerationId"] not in {row["dataGenerationId"] for row in image["data"]["auditEvents"]}
            and target["dataGenerationId"] not in {row["dataGenerationId"] for row in cut.main["auditEvents"]
                                                   if row.get("transitionIndexId") != binding["transitionId"]}),
           "generation_reuse")
    if proposal.mode == "TRANSFER":
        demand(payload["transferId"] == origin["transferId"] and payload["sourceRetiredConfirmed"] is True,
               "planned_retirement_required")
        demand(not any(row["id"] == origin["transferId"] for row in cut.main["deviceTransfers"]), "transfer_seen_on_target")
    return image, digest


def _protect(cut, proposal, supported):
    if cut.root is None:
        return
    root = cut.root
    protected = proposal.binding["protectedBranch"]
    demand(protected is not None and proposal.protected_path is not None, "previous_branch_proof_required")
    row = next((row for row in cut.main["backupHistory"] if row["id"] == protected["backupId"]), None)
    if row is None:
        raise ValueError("previous_branch_not_verified")
    raw = proposal.protected_path.read_bytes()
    archived = verified_copy(row, raw, supported, root["environment"])
    demand(archived is not None and row["backupType"] in {"LOCAL", "EXTERNAL"}, "previous_branch_not_verified")
    demand(all(archived[field] == protected[field] for field in BACKUP_BINDING_FIELDS)
           and row["checksum"] == protected["checksum"], "previous_branch_binding")
    ready = root["transition"] is None
    demand(row["businessRevision"] == root["businessRevision"]
           and row["recoveryRevision"] == root["recoveryRevision"] - (not ready)
           and all(archived[field] == root["installationId" if field == "sourceInstallationId" else field]
                   for field in BACKUP_BINDING_FIELDS if field != "recoveryRevision"), "previous_branch_stale")
    # Prove the exact prior branch apart from its own verified-copy paperwork
    # and this transition's ROOT reservation, neither of which changes history.
    before = archived["data"]
    demand(all(before[name] == rows for name, rows in cut.main.items()
               if name not in {"metadata", "auditEvents", "backupHistory"}), "previous_branch_changed")
    old_audit = {entry["id"]: entry for entry in before["auditEvents"]}
    additions = [entry for entry in cut.main["auditEvents"] if entry["id"] not in old_audit]
    demand(old_audit == {entry["id"]: entry for entry in cut.main["auditEvents"] if entry["id"] in old_audit}
           and any(entry["payload"]["action"] == "BACKUP_VERIFIED"
                   and entry["payload"]["backupId"] == row["id"] and entry["payload"]["checksum"] == row["checksum"]
                   and matches_verified_receipt(entry, row) for entry in additions)
           and all(_copy_paperwork(entry, row) or _own_start(entry, proposal, root)
                   for entry in additions), "previous_branch_audit_changed")
    demand([item for item in cut.main["backupHistory"] if item["id"] != row["id"]] == before["backupHistory"],
           "previous_branch_history_changed")
    old_root = before["metadata"][0]
    exempt = {"technicalRevision", "recoveryRevision", "transition", "lease", "writerFencingToken", "lastTechnicalCommitAt"}
    demand(all(root[key] == value for key, value in old_root.items() if key not in exempt), "previous_branch_root_changed")


def _copy_paperwork(entry, row):
    return (entry["payload"]["action"] in {"BACKUP_GENERATED", "BACKUP_EXPORTED", "BACKUP_VERIFIED"}
            and entry["payload"]["backupId"] == row["id"])


def _start_payload(binding):
    return {"action": "RESTORE_STARTED", "restoreId": binding["transitionId"],
            "sourceBackupId": binding["sourceBackupId"], "checksum": binding["frozenChecksum"]}


def _own_start(entry, proposal, root):
    return (root["transition"] is not None and proposal.binding["kind"] == "RESTORE"
            and entry["payload"] == _start_payload(proposal.binding) and entry["receipt"] is None
            and entry["technicalRevision"] == root["technicalRevision"])


def _record_start(cut, proposal):
    root, binding, key = cut.root, proposal.binding, proposal.started_event_id
    event = {name: root[name] for name in ("databaseId", "installationId", "dataGenerationId", "authorityEpoch",
                                          "businessRevision", "technicalRevision")}
    event.update(id=key, eventKey=key, eventSchemaVersion=1, eventType="RESTORE_STATUS_CHANGED",
                 sequenceInCommit=0, correlationId=binding["commandId"], occurredAt=binding["createdAt"],
                 sessionId=None, operationIntentId=None, playerId=None, payload=_start_payload(binding), receipt=None)
    cut.main["auditEvents"].append(event)


def _advance_root(root):
    for revision in ("recoveryRevision", "technicalRevision"):
        demand(root[revision] < SAFE, "revision_overflow")
        root[revision] += 1


def _activate_main(cut, proposal):
    payload = proposal.command["payload"]
    binding = proposal.binding
    issues = tuple(standard_control_errors(cut, payload, binding))
    demand(not issues, issues)
    result = deepcopy(cut)
    result.root.update(binding["to"])
    _advance_root(result.root)
    result.root.update(transition={"phase": "MAIN_COMMITTED", "binding": binding}, activatedAt=binding["createdAt"])
    candidates = [row for row in proposal.main_image["auditEvents"] if row.get("transitionIndexId") == binding["transitionId"]]
    demand(len(candidates) == 1 and validator("auditEvents").is_valid(candidates[0])
           and candidates[0].get("transitionIndexStage") == "MAIN_COMMITTED", "activation_receipt_missing")
    event = candidates[0]
    expected = {key: value for key, value in payload.items() if key != "type"}
    expected.update(action="DEVICE_ACTIVATED", transitionId=binding["transitionId"], transitionStage="MAIN_COMMITTED",
                    checksum=binding["frozenChecksum"], newGenerationId=result.root["dataGenerationId"])
    demand(event["payload"] == expected and all(event[key] == result.root[key] for key in
           ("databaseId", "dataGenerationId", "installationId", "authorityEpoch", "technicalRevision", "businessRevision"))
           and event["receipt"] is not None
           and event["receipt"]["recoveryRevision"] == result.root["recoveryRevision"], "activation_receipt_context")
    result.main["auditEvents"].append(deepcopy(event))
    return result


def _main(cut, proposal, supported):
    if cut.root is None:
        accepted = proposal.binding["acceptedLocalRevision"]
        demand(accepted == proposal.command.get("expectedLocalRevision") and accepted == cut.local["revision"] - 1
               and proposal.binding["protectedBranch"] is None and proposal.protected_path is None
               and all(cut.local["context"].get(key) == value for key, value in proposal.command["authority"].items()),
               "bootstrap_cas")
    image, digest = _source(cut, proposal, supported)
    _protect(cut, proposal, supported)
    binding = proposal.binding
    new = Cut(deepcopy(proposal.main_image), cut.local)
    _validate(new)
    root, incoming = new.root, image["data"]["metadata"][0]
    demand(root is not None and root["transition"] == {"phase": "MAIN_COMMITTED", "binding": binding}, "main_binding")
    if proposal.mode == "STANDARD":
        demand(root["schemaVersion"] == incoming["schemaVersion"] and root["lastRestoreId"] == binding["transitionId"],
               "main_import_projection")
    demand(root["pendingMigrationId"] is None and root["appProcess"] is None and root["activatedAt"] is None,
           "imported_process_or_activation")
    demand(tuple(root[field] for field in REVISIONS) ==
           (incoming["businessRevision"], incoming["recoveryRevision"] + 1, incoming["technicalRevision"] + 1), "import_revisions")
    issues = tuple(restore_funding_witness_errors(image, new.main, binding["transitionId"], digest=digest))
    demand(not issues, issues)
    main_event = _events(new, binding)["MAIN_COMMITTED"]
    demand(main_event["receipt"]["recoveryRevision"] == root["recoveryRevision"]
           and main_event["businessRevision"] == root["businessRevision"]
           and main_event["technicalRevision"] == root["technicalRevision"]
           and main_event["authorityEpoch"] == root["authorityEpoch"]
           and main_event["installationId"] == root["installationId"], "main_receipt_context")
    payload = main_event["payload"]
    demand(payload.get("mode", "EMERGENCY") == proposal.mode, "main_import_mode")
    if proposal.mode != "EMERGENCY":
        demand(payload["previousGenerationId"] == binding["from"]["dataGenerationId"]
               and payload["newGenerationId"] == root["dataGenerationId"]
               and payload["restoreId"] == binding["transitionId"], "main_import_generation")
    else:
        demand(payload["reason"] == proposal.command["payload"]["reason"], "emergency_reason_binding")
    for name in image["data"].keys() - {"metadata", "auditEvents", "deviceTransfers"}:
        expected = deepcopy(image["data"][name])
        if name in {"gameDrafts", "settings"}:
            for row in expected:
                row["lastWrite"] = None
        demand(new.main[name] == expected, ("import_table_changed", name))
    history = {row["id"]: row for row in image["data"]["deviceTransfers"]}
    installed = {row["id"]: row for row in new.main["deviceTransfers"]}
    relevant = {payload["transferId"]} if proposal.mode != "STANDARD" else set()
    demand({key: value for key, value in history.items() if key not in relevant}
           == {key: value for key, value in installed.items() if key not in relevant}, "import_transfer_history_changed")
    return new


def _final(cut, proposal, main):
    final = deepcopy(main)
    _advance_root(cut.root)
    revisions = {name: cut.root[name] for name in REVISIONS}
    final.update(id=proposal.final_event_id, eventKey=proposal.final_event_id,
                 transitionIndexStage="FINAL", sequenceInCommit=0, **{
        key: value for key, value in revisions.items() if key != "recoveryRevision"})
    final["payload"]["transitionStage"] = "FINAL"
    final["receipt"].update(transitionStage="FINAL", mainEventId=main["id"], **revisions)
    del final["requestScope"], final["requestKey"]
    cut.root["transition"] = None
    cut.main["auditEvents"].append(final)


def project(cut, proposal, label, supported):
    """Project one allowed cut from persisted records, without changing either store."""
    _validate(cut)
    binding = proposal.binding
    events = _events(cut, binding)
    next_step = _step(cut, binding, events)
    _request_binding(proposal)
    if label == "read_main":
        demand(next_step in {"local_committed", "final"}, "main_receipt_not_readable")
        return cut, deepcopy(events["MAIN_COMMITTED"]["receipt"])
    demand(label == next_step, "invalid_transition_order")
    if label == "read_final":
        return cut, deepcopy(events["FINAL"]["receipt"])
    if label in {"root_prepared", "local_prepared"} and (cut.root is None or cut.root["transition"] is None):
        _authorize_entry(cut, proposal)
        if not proposal.activation:
            _source(cut, proposal, supported)
            _protect(cut, proposal, supported)
    result = deepcopy(cut)
    if label == "root_prepared":
        _advance_root(result.root)
        demand(result.root["writerFencingToken"] < SAFE, "fence_overflow")
        result.root["writerFencingToken"] += 1
        result.root.update(transition={"phase": "PREPARED", "binding": deepcopy(binding)}, lease=None)
        if binding["kind"] == "RESTORE":
            _record_start(result, proposal)
    elif label == "local_prepared":
        result.local.update(transition=deepcopy(binding), revision=cut.local["revision"] + 1)
    elif label == "main_committed":
        result = _activate_main(cut, proposal) if proposal.activation else _main(cut, proposal, supported)
    elif label == "local_committed":
        result.local.update(context=deepcopy(binding["to"]), transition=None,
                            lastCompletedTransitionId=binding["transitionId"], revision=cut.local["revision"] + 1)
    elif label == "final":
        if proposal.activation:
            issues = tuple(standard_control_errors(cut, proposal.command["payload"], binding))
            demand(not issues, issues)
        _final(result, proposal, events["MAIN_COMMITTED"])
    _validate(result)
    return result, None


def remaining_stages(cut, proposal):
    _validate(cut)
    step = _step(cut, proposal.binding, _events(cut, proposal.binding))
    return STAGES[STAGES.index(step):] if step in STAGES else ()


def ordinary_finance_allowed(cut):
    root = cut.root
    return (root is not None and root["authorityStatus"] == "ACTIVE" and root["transition"] is None
            and cut.local["transition"] is None and all(root.get(key) == value for key, value in cut.local["context"].items())
            and not any(root["safetyGates"].values()))


def activation_barrier(cut, payload):
    """Common import barriers only. Passing them never performs ACTIVATE."""
    if not validator("Command_TRANSFER_ACTIVATE").is_valid(payload):
        return "invalid_activation_payload"
    root, local = cut.root, cut.local
    if root is None or root["transition"] is not None or local["transition"] is not None:
        return "import_not_final"
    if root["authorityStatus"] != "RECOVERY_PENDING" or any(root.get(key) != value for key, value in local["context"].items()):
        return "activation_authority"
    if any(root["safetyGates"].values()):
        return "physical_controls_required"
    return None


class Coordinator:
    def __init__(self, store, gate, supported):
        self.store, self.gate, self.supported = store, gate, supported

    def advance(self, proposal, label, *, token, expected, quote=None):
        self.gate.check(token)
        before = self.store.read()
        demand(before.stamp() == expected, "stale_cas")
        if label in STAGES:
            demand(quote is not None and quote.stamp == expected and quote.plan == proposal.capacity_identity()
                   and quote.result.status == "PASS", "capacity_not_admitted")
        after, receipt = project(before, proposal, label, self.supported)
        self.gate.check(token)
        if after != before:
            self.store.compare_and_commit(before, after)
        return receipt

    def abandon_bootstrap(self, proposal, *, token, expected, confirmed):
        """DEC-541. Restore pending before first MAIN contains only staged bytes."""
        self.gate.check(token)
        before = self.store.read()
        demand(before.stamp() == expected, "stale_cas")
        _validate(before)
        _request_binding(proposal)
        demand(confirmed is True and before.root is None and before.local["transition"] == proposal.binding
               and proposal.binding["kind"] == "RESTORE", "bootstrap_abandon_denied")
        after = deepcopy(before)
        after.local.update(transition=None, revision=before.local["revision"] + 1)
        _validate(after)
        self.gate.check(token)
        self.store.compare_and_commit(before, after)
