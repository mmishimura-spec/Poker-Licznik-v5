"""The 55 request discriminators and source-derived baseline write matrix."""

from audit import AUDIT_ROWS, REVISIONS, SETTINGS, table
from schemas import DEFS, choice, obj, ref, tagged, union

COMMAND_ROWS = table("41-p1-command-revision-matrix.md", 4)
WRITE_ROWS = table("62-final-03-atomic-write-and-recovery-contracts.md", 6)
WRITE_MATRIX = {row[0]: dict(zip(("preconditions", "writes", "classification", "receipt", "phase"), row[1:]))
                for row in WRITE_ROWS}
DEFS.update({
    "OpeningPlayer": obj("playerId:U displayName:Name reserveCents:M"),
    "InitialChipSet": obj("chipSetId:U versionId:U colors:ColorDefinition[]"),
    "HistoricalRecordPayload": obj("type:=HISTORICAL_GAME_RECORD gameId:U sessionId:U snapshot:GameSnapshotV1"),
    "HistoricalBootstrapRequest": obj("commandId:U idempotencyKey:K payload:HistoricalRecordPayload"),
    "BackupAction": choice("GENERATED EXPORTED VERIFIED FAILED ROTATED"),
    "ActiveCommandAuthority": obj(
        "databaseId:U installationId:U dataGenerationId:U authorityEpoch:N fencingToken:N environment:TEST|PROD"
    ),
    "BootstrapCommandAuthority": obj(
        "databaseId:Null installationId:U dataGenerationId:Null authorityEpoch:=0 authorityStatus:=UNASSIGNED "
        "transferId:Null environment:TEST|PROD"
    ),
    "BootstrapRevisions": obj("expectedBusinessRevision:Null expectedDraftId:Null expectedDraftRevision:Null expectedIntentRevision:Null"),
    "CommandRevisions": union(
        obj("expectedBusinessRevision:N expectedDraftId:Null expectedDraftRevision:Null expectedIntentRevision:N?"),
        obj("expectedBusinessRevision:N expectedDraftId:U expectedDraftRevision:N expectedIntentRevision:N?"),
    ),
})
OVERRIDES = {
    "CASH_CONTROL_RESOLVE": tagged("stage", {
        "RECORD_COMMITTED": "cause:CR03|CR04|CR05|CR06|CR08|CR09 evidence:CashControlEvidenceInput",
        "FINAL_RECONCILED": "cause:CR01|CR02|CR03|CR04|CR05|CR06|CR07|CR08|CR09 evidence:Null",
        "FOREIGN_CASH_RETURN": "cause:=CR08 evidence:CashControlEvidenceInput",
    }, "type:=CASH_CONTROL_RESOLVE controlId:U reason:T"),
    "RESTORE": tagged("mode", {"STANDARD": "", "TRANSFER": "transferId:U sourceRetiredConfirmed:True"},
                      "type:=RESTORE backupId:U checksum:H reason:T"),
    "TRANSFER_ACTIVATE": tagged("mode", {
        "STANDARD": "restoreId:U",
        "TRANSFER": "transferId:U sourceRetiredConfirmed:True",
        "EMERGENCY": "transferId:U sourceUnavailableConfirmed:True noOtherActiveTargetConfirmed:True",
    }, "type:=TRANSFER_ACTIVATE backupId:U cashReconciliationId:U chipInventoryId:U confirmed:True"),
    "SETTING_CHANGE": tagged("key", {key: f"value:{kind}" for key, kind in SETTINGS.items()},
                              "type:=SETTING_CHANGE expectedSettingRevision:N"),
    "CASH_CONTROL_START": obj("type:=CASH_CONTROL_START controlId:U sessionId:U? trigger:CashTrigger"),
    "CHIP_CONTROL_START": obj("type:=CHIP_CONTROL_START inventoryId:U sessionId:U? versionId:U trigger:ChipTrigger"),
    "HISTORICAL_GAME_RECORD": ref("HistoricalRecordPayload"),
}
for command, fields, _, _ in COMMAND_ROWS:
    payload = OVERRIDES.get(command)
    if payload is None:
        payload = obj(f"type:={command} " + fields.replace(",", " ").replace("/", "|").replace("SemVer", "V"))
    DEFS[f"Command_{command}"] = payload
DEFS["CommandPayload"] = union(*(ref(f"Command_{row[0]}") for row in COMMAND_ROWS))
DEFS["OrdinaryCommandPayload"] = union(*(ref(f"Command_{row[0]}") for row in COMMAND_ROWS
                                        if row[0] not in {"OPENING_BALANCE", "HISTORICAL_GAME_RECORD"}))
DEFS["BootstrapCommandPayload"] = union(ref("Command_OPENING_BALANCE"), ref("Command_RESTORE"), ref("Command_EMERGENCY_TAKEOVER"))
ENVELOPE = "contractVersion:=1 commandId:U idempotencyKey:K issuedAt:UTC commandHash:H"
DEFS["CommandEnvelopeV1"] = union(
    obj(f"{ENVELOPE} authority:ActiveCommandAuthority revisions:CommandRevisions payload:OrdinaryCommandPayload"),
    obj(f"{ENVELOPE} authority:BootstrapCommandAuthority revisions:BootstrapRevisions payload:BootstrapCommandPayload expectedLocalRevision:N"),
)
DEFS["CommandResultV1"] = tagged("status", {
    "COMMITTED": "result:CommandSuccess", "ALREADY_COMMITTED": "result:CommandSuccess",
    "REJECTED": "error:DomainErrorV1", "RECOVERY_REQUIRED": "intentId:U? error:DomainErrorV1",
}, "contractVersion:=1 commandId:U correlationId:U")
COMMON_RESULT = f"{REVISIONS} dataGenerationId:U intentId:U? transactionIds:U[] movementIds:U[] auditEventIds:U[] changed:B"
DEFS["CommandSuccess"] = union(
    obj(f"{COMMON_RESULT} phase:PREPARED|PHYSICAL_CONFIRMED|FINAL|NON_PHYSICAL"),
    obj(f"{COMMON_RESULT} phase:=PREPARED transition:PendingTransitionResult"),
    obj(f"{COMMON_RESULT} phase:=FINAL transition:FinalTransitionResult"),
)
DEFS["PendingTransitionResult"] = obj("transitionId:U stage:MAIN_COMMITTED|PREPARED requiresContinuation:True")
DEFS["FinalTransitionResult"] = obj("transitionId:U stage:=FINAL", requiresContinuation={"const": False})


def check_inventory():
    names = [row[0] for row in COMMAND_ROWS]
    if len(set(names)) != len(names) or set(names) != WRITE_MATRIX.keys() or len(names) != 55:
        raise ValueError("Command catalog and write matrix disagree")
    actions = {row[1] for row in AUDIT_ROWS}
    for cmd, write in WRITE_MATRIX.items():
        missing = {token.strip() for token in write["receipt"].split("/")} - actions - {"CAS_ONLY"}
        if missing:
            raise ValueError(f"{cmd}: unknown receipt action(s) {sorted(missing)}")


def command_context_errors(payload, indexes):
    """Check branch-specific relations that strict JSON types cannot express."""
    if payload["type"] == "RECOVERY_OBSERVE":
        scope = payload["scope"]
        intent = indexes["operationIntents"].get(payload["intentId"])
        if not intent or scope["intentId"] != payload["intentId"]:
            yield "recovery_observation_intent"
        elif scope["kind"] == "STEP" and not any(step["stepId"] == scope["stepId"] for step in intent["recoverySteps"]):
            yield "recovery_observation_step"
