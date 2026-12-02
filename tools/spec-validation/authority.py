"""ROOT/LOCAL and backup projection contracts from documents 61, 58, 63 and 64."""

from audit import REVISIONS
from schemas import DEFS, RECORDS, choice, obj, tagged

CONTEXT = "installationId:U authorityEpoch:N environment:TEST|PROD"
MAIN = "databaseId:U dataGenerationId:U"
DEFS.update({
    "RecoveryAuthorityBinding": tagged("reason", {
        "RESTORE": "restoreId:U", "PLANNED_TRANSFER": "transferId:U", "EMERGENCY": "transferId:U",
    }, "backupId:U checksum:H newGenerationId:U"),
    "ProtectedBranch": obj(
        "backupId:U databaseId:U sourceInstallationId:U dataGenerationId:U environment:TEST|PROD schemaVersion:P "
        "businessRevision:N recoveryRevision:N checksum:H"
    ),
    "SafetyLock": obj("lock:Lock reason:T activatedAt:UTC"),
    "SafetyGates": obj("cashCheckRequired:B chipInventoryRequired:B locks:SafetyLock[]"),
    "WriterLease": obj("ownerId:U fencingToken:N expiresAt:UTC"),
    "RootTransition": obj("binding:TransitionBinding phase:TransitionStageBeforeFinal"),
    "TransitionStageBeforeFinal": choice("PREPARED MAIN_COMMITTED"),
    "TransitionBinding": obj(
        "transitionId:U kind:INITIALIZE|RESTORE|TRANSFER_LOCK|RETIRE|TRANSFER_CANCEL|ACTIVATE|EMERGENCY commandId:U commandKey:K "
        "commandHash:H from:AuthorityContext to:AuthorityContext sourceBackupId:U? frozenChecksum:H? acceptedLocalRevision:P? "
        "protectedBranch:ProtectedBranch? createdAt:UTC"
    ),
    "InstallationAuthorityRecordV1": obj(
        "recordVersion:=1 context:AuthorityContext revision:P transition:TransitionBinding? lastCompletedTransitionId:U? "
        "retiredTransferId:U? retiredBackupId:U? retiredChecksum:H?"
    ),
    "BuildIdentity": obj("version:V buildId:H environment:TEST|PROD minSchemaVersion:P maxSchemaVersion:P"),
    "StartRevisions": obj(REVISIONS),
})
DEFS["AuthorityContext"] = tagged("authorityStatus", {
    "UNASSIGNED": "databaseId:Null dataGenerationId:Null transferId:Null recoveryAuthorityBinding:Null",
    "ACTIVE": f"{MAIN} transferId:U? recoveryAuthorityBinding:Null",
    "TRANSFER_PENDING": f"{MAIN} transferId:U recoveryAuthorityBinding:Null",
    "RETIRED": f"{MAIN} transferId:U recoveryAuthorityBinding:Null",
    "RECOVERY_PENDING": f"{MAIN} transferId:U? recoveryAuthorityBinding:RecoveryAuthorityBinding",
}, CONTEXT)
DEFS["Null"] = {"type": "null"}
DEFS["AppProcessBinding"] = tagged("kind", {"UPDATE": "reason:Null", "ROLLBACK": "reason:T"},
    "commandId:U commandKey:K commandHash:H from:BuildIdentity to:BuildIdentity databaseId:U installationId:U "
    "dataGenerationId:U authorityEpoch:N schemaVersion:P createdAt:UTC startEventId:U startRevisions:StartRevisions"
)
ROOT_FIELDS = (
    "id:=ROOT databaseId:U installationId:U dataGenerationId:U schemaVersion:P appVersion:V "
    f"{REVISIONS} initializationMarker:=INITIALIZED environment:TEST|PROD authorityEpoch:N "
    "authorityStatus:ACTIVE|TRANSFER_PENDING|RECOVERY_PENDING|RETIRED transferId:U? recoveryAuthorityBinding:RecoveryAuthorityBinding? "
    "activeGameId:U? activeDraftId:U? activeOperationIntentId:U? nextGameNumber:P safetyGates:SafetyGates transition:RootTransition? "
    "pendingMigrationId:U? lastRestoreId:U? lastWrite:LastWrite? activatedAt:UTC? lastTransferAt:UTC? lastBusinessCommitAt:UTC? "
    "lastTechnicalCommitAt:UTC? createdAt:UTC appProcess:AppProcessBinding? activeBuild:BuildIdentity"
)
RECORDS["metadata"] = obj(ROOT_FIELDS + " writerFencingToken:N lease:WriterLease?")
DEFS["RootBackupProjection"] = obj(ROOT_FIELDS)


def local_errors(local):
    context = local["context"]
    if context["authorityStatus"] == "UNASSIGNED" and context["authorityEpoch"] != 0:
        yield "bootstrap_local_epoch"
    retired = [local[k] for k in ("retiredTransferId", "retiredBackupId", "retiredChecksum")]
    if any(v is None for v in retired) != all(v is None for v in retired):
        yield "partial_retired_artifact"
    if context["authorityStatus"] == "RETIRED" and (retired[0] is None or retired[0] != context["transferId"]):
        yield "retired_artifact_required"
    binding = context["recoveryAuthorityBinding"]
    if binding and binding["newGenerationId"] != context["dataGenerationId"]:
        yield "local_recovery_generation"


def root_errors(root):
    if not root["businessRevision"] <= root["recoveryRevision"] <= root["technicalRevision"]:
        yield "root_revision_order"
    if root.get("lease") and root["lease"]["fencingToken"] != root["writerFencingToken"]:
        yield "root_lease_fence"
    status, binding = root["authorityStatus"], root["recoveryAuthorityBinding"]
    if (status == "RECOVERY_PENDING") != (binding is not None):
        yield "root_recovery_binding"
    if binding and binding["newGenerationId"] != root["dataGenerationId"]:
        yield "root_recovery_generation"
    if status in {"TRANSFER_PENDING", "RETIRED"} and root["transferId"] is None:
        yield "root_transfer_required"
    gates = [lock["lock"] for lock in root["safetyGates"]["locks"]]
    if len(gates) != len(set(gates)):
        yield "root_duplicate_gate"
    active = root["activeBuild"]
    if (active["version"], active["environment"]) != (root["appVersion"], root["environment"]):
        yield "root_build_identity"
    if not active["minSchemaVersion"] <= root["schemaVersion"] <= active["maxSchemaVersion"]:
        # During M2 the known transitional source/target pair is checked elsewhere.
        if root["pendingMigrationId"] is None:
            yield "root_build_schema"
