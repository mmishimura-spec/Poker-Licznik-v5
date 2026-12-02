"""Translate the normative audit table and its later, explicit refinements."""

from schemas import DOCS, DEFS, RECORDS, array, choice, literal, obj, ref, tagged, union


def table(document, columns):
    matches = []
    for line in (DOCS / document).read_text(encoding="utf-8").splitlines():
        if line.startswith("| ") and line.endswith(" |"):
            fields = tuple(cell.strip() for cell in line[1:-1].split("|"))
            if len(fields) == columns and fields[0].isupper():
                matches.append(fields)
    return matches


AUDIT_ROWS = table("38-p1-audit-variants.md", 4)
TRANSITIONS = table("44-p1-staged-receipts-and-validation.md", 4)
STAGES = {}
for _, _, main_action, final_action in TRANSITIONS:
    STAGES.setdefault(main_action, []).append("MAIN_COMMITTED")
    STAGES.setdefault(final_action, []).append("FINAL")

DEFS.update({
    "Session": obj("sessionId:U gameId:U gameNumber:P"),
    "Rev": obj("revisionId:U revisionNumber:N snapshotHash:H"),
    "BalanceChange": obj("accountId:U beforeCents:M afterCents:M"),
    "Ledger": obj("transactionIds:U[] balanceChanges:BalanceChange[]"),
    "QuantityChange": obj("colorId:U chipSetVersionId:U bucket:AVAILABLE|IN_GAME|DISABLED|MISSING before:N after:N"),
    "Chips": obj("movementIds:U[] quantityChanges:QuantityChange[]"),
    "ErrorRef": obj("code:DomainErrorCode correlationId:U"),
    "Lock": choice("CASH_PENDING RECOVERY_REQUIRED CASH_MISMATCH DATA_INVALID READ_ONLY RESTORING UPDATING MIGRATING"),
    "Verification": choice("VERIFIED UNVERIFIED PENDING"),
    "FundingSource": choice("CASH RESERVE"),
    "CorrectionMode": choice("METADATA_ONLY RECORD_CORRECTION PHYSICAL_CORRECTION"),
    "IntentStatus": choice("PREPARED PHYSICAL_CONFIRMED RECOVERY_REQUIRED COMMITTED CANCELLED RESOLVED_PARTIAL"),
    "ParticipantHistory": obj("id:U playerId:U playerNameSnapshot:Name position:N status:SELECTED|REMOVED"),
    "ObservationScope": choice("ORIGINAL STEP"),
    "StartingMoney": {"type": "integer", "minimum": 1, "maximum": 10000000},
    "QuickMoney": array(ref("StartingMoney"), maxItems=12, uniqueItems=True),
    "StartProfile": obj("smallPercent:Percent mediumPercent:Percent largePercent:Percent"),
    "RankingMetric": choice("NET ROI WIN_RATE MEAN_NET GAME_COUNT BEST_NET PROFIT_FACTOR"),
    "TransitionStage": choice("MAIN_COMMITTED FINAL"),
})
BUSINESS_SETTINGS = {
    "finance.startingLimitCents": "StartingMoney",
    "finance.defaultBuyInCents": "StartingMoney",
    "finance.quickRebuyAmounts": "QuickMoney",
    "finance.businessTimeZone": "Text",
    "chips.activeChipSetVersionId": "U",
    "chips.startProfile": "StartProfile",
    "chips.rebuyProfile": "=MIN_CHIP_COUNT",
}
SETTINGS = {
    **BUSINESS_SETTINGS,
    "ui.theme": "LIGHT|DARK",
    "ui.language": "=pl-PL",
    "backup.reminders": "True",
    "statistics.rankingMetric": "RankingMetric",
    "statistics.minimumEfficiencyGames": "P",
    "statistics.movingAverageWindow": "P",
    "statistics.includeArchivedPlayers": "B",
    "statistics.timeZone": "Text",
}


def payload_schema(action, fields):
    base = f"action:={action}"
    if action == "BUY_IN_COMMITTED":
        return tagged("provenance", {"ORIGINAL": "allocationId:U", "RECONSTRUCTED": "controlId:U batchId:U"},
                      f"{base} session:Session playerId:U fundingId:U ledger:Ledger chips:Chips")
    if action == "CASH_MISMATCH_RESOLVED":
        return tagged("stage", {"RECORD_COMMITTED": "batchId:U", "FINAL_RECONCILED": ""},
                      f"{base} controlId:U observationId:U reason:T")
    if action == "SAFETY_LOCK_RESOLVED":
        return union(obj(f"{base} lock:Lock reason:T"), obj(
            f"{base} lock:=UPDATING reason:T processKind:UPDATE|ROLLBACK fromBuildId:H targetBuildId:H error:ErrorRef"
        ))
    if action == "BUSINESS_SETTING_CHANGED":
        return tagged("key", {key: f"previousValue:{kind} newValue:{kind}" for key, kind in BUSINESS_SETTINGS.items()}, base)
    if action == "RESTORE_COMPLETED":
        return tagged("mode", {"STANDARD": "", "TRANSFER": "transferId:U sourceInstallationId:U sourceRetiredConfirmed:True"},
                      f"{base} {fields} transitionId:U transitionStage:TransitionStage")
    if action == "DEVICE_ACTIVATED":
        return tagged("mode", {
            "STANDARD": "restoreId:U",
            "TRANSFER": "transferId:U sourceRetiredConfirmed:True",
            "EMERGENCY": "transferId:U sourceUnavailableConfirmed:True noOtherActiveTargetConfirmed:True",
        }, f"{base} transitionId:U transitionStage:TransitionStage backupId:U checksum:H newGenerationId:U "
           "cashReconciliationId:U chipInventoryId:U confirmed:True")
    if action in STAGES:
        allowed = "|".join(STAGES[action])
        fields += f" transitionId:U transitionStage:{allowed if '|' in allowed else '=' + allowed}"
    if action in {"PLAYER_CREATED", "PLAYER_RENAMED", "SESSION_CANCELLED"}:
        fields = fields.replace("name:T", "name:Name").replace("Name:T", "Name:Name")
        if action == "SESSION_CANCELLED":
            DEFS["ParticipantHistory"]["properties"]["playerNameSnapshot"] = ref("Name")
    return obj(f"{base} {fields}")


for event_type, action, field_text, _ in AUDIT_ROWS:
    DEFS[f"Audit_{action}"] = payload_schema(action, field_text)
DEFS["AuditPayload"] = union(*(ref(f"Audit_{action}") for _, action, _, _ in AUDIT_ROWS))

REVISIONS = "businessRevision:N technicalRevision:N recoveryRevision:N"
DEFS["LastWrite"] = obj(
    "commandId:U commandHash:H committedRevision:N"
)
RECORDS["settings"] = tagged("key", {key: f"value:{kind}" for key, kind in SETTINGS.items()},
                            "valueSchemaVersion:=1 revision:N updatedAt:UTC lastWrite:LastWrite?")

ERROR_ROWS = table("40-p1-settings-errors-commands.md", 2)
ERROR_DETAILS = {
    "VALIDATION_FAILED": obj("issues:ValidationIssue[]"),
    **{code: obj(details.replace(",", " ").replace("/", "|"))
       for code, details in ERROR_ROWS if code != "VALIDATION_FAILED"},
}
CHECKS = (
    " ".join(f"DBI-{n:02}" for n in range(1, 31)),
    " ".join(f"AV-{n:02}" for n in range(1, 21)),
)
version_section = (DOCS / "61-final-02-root-history-and-backup-contracts.md").read_text(
    encoding="utf-8"
).split("## 6. ContractName", 1)[1].split("## 7.", 1)[0]
CONTRACT_NAMES = [
    line.split("|")[1].strip()
    for line in version_section.splitlines()
    if line.startswith("| ") and not line.startswith("| ContractName ")
]
DEFS.update({
    "ContractName": {"enum": CONTRACT_NAMES},
    "ValidationIssue": obj("path:SafeFieldPath rule:ValidationRule"),
    "SafeFieldPath": {"type": "string", "maxLength": 256, "pattern": r"^[A-Za-z0-9._\[\]]*(?![\s\S])"},
    "ValidationRule": choice("REQUIRED UNKNOWN_FIELD TYPE RANGE ENUM FORMAT DUPLICATE RELATION INVARIANT LIMIT"),
    "AuthorityStatus": choice("UNASSIGNED ACTIVE TRANSFER_PENDING RECOVERY_PENDING RETIRED"),
    "AuthorityReason": choice("NOT_ACTIVE TRANSITION_PENDING LOCAL_MISSING CONTEXT_MISMATCH SAFETY_LOCK"),
    "DBICheckId": choice(CHECKS[0]),
    "AVCheckId": choice(CHECKS[1]),
})
ERROR_DETAILS["VALIDATION_FAILED"]["properties"]["issues"]["maxItems"] = 100
ERROR_DETAILS["DATA_INVALID"] = obj("checkId:DBICheckId")
ERROR_DETAILS["SOLVER_INVALID_RESULT"] = obj("requestId:U checkId:AVCheckId")
DEFS["DomainErrorV1"] = union(*(obj(
    f"code:={code} errorSchemaVersion:=1 severity:INFO|WARNING|ERROR|CRITICAL messageKey:=error.{code} "
    "correlationId:U retryable:B recoveryRequired:B",
    details=details,
) for code, details in ERROR_DETAILS.items()))
DEFS["StoredOutcome"] = union(
    obj("kind:=COMMITTED", error={"type": "null"}),
    obj("kind:=RECOVERY_REQUIRED error:DomainErrorV1"),
    obj("kind:=PROCESS_FAILED error:DomainErrorV1"),
)
DEFS["StandardReceipt"] = obj(
    "kind:=STANDARD commandId:U commandKey:K commandHash:H phase:PREPARED|PHYSICAL_CONFIRMED|FINAL|NON_PHYSICAL "
    f"intentId:U? {REVISIONS} dataGenerationId:U outcome:StoredOutcome",
    resultReferenceIds=array(ref("U"), minItems=1, maxItems=1),
)
DEFS["TransitionReceipt"] = union(
    obj(f"kind:=TRANSITION transitionStage:=MAIN_COMMITTED commandId:U commandKey:K commandHash:H transitionId:U "
        f"requestInstallationId:U requestGenerationId:U? committedGenerationId:U {REVISIONS} committedAt:UTC",
        mainEventId={"type": "null"}),
    obj(f"kind:=TRANSITION transitionStage:=FINAL commandId:U commandKey:K commandHash:H transitionId:U "
        f"requestInstallationId:U requestGenerationId:U? committedGenerationId:U {REVISIONS} committedAt:UTC mainEventId:U"),
)
AUDIT_COMMON = (
    "id:U eventSchemaVersion:=1 eventKey:K eventType:AuditType databaseId:U installationId:U dataGenerationId:U "
    "authorityEpoch:N businessRevision:N technicalRevision:N sequenceInCommit:N correlationId:U occurredAt:UTC "
    "sessionId:U? playerId:U? operationIntentId:U? payload:AuditPayload"
)
DEFS["AuditType"] = {"enum": sorted({row[0] for row in AUDIT_ROWS})}
DEFS["AuditEventV1"] = {
    "allOf": [
        union(
            obj(AUDIT_COMMON, receipt={"type": "null"}),
            obj(f"{AUDIT_COMMON} receipt:StandardReceipt requestScope:Text requestKey:K"),
            obj(f"{AUDIT_COMMON} receipt:TransitionReceipt requestScope:Text requestKey:K "
                "transitionIndexId:U transitionIndexStage:=MAIN_COMMITTED"),
            obj(f"{AUDIT_COMMON} receipt:TransitionReceipt transitionIndexId:U transitionIndexStage:=FINAL"),
        ),
        union(*({"properties": {"eventType": literal(event_type), "payload": ref(f"Audit_{action}")}}
                for event_type, action, _, _ in AUDIT_ROWS)),
    ]
}
RECORDS["auditEvents"] = ref("AuditEventV1")


def receipt_errors(event, main_events):
    """Check receipt/envelope links against the retained branch, not timestamp guesses."""
    pay, rcpt = event["payload"], event["receipt"]
    action = pay["action"]
    if not rcpt:
        if action in STAGES:
            yield "transition_action_without_receipt"
        if action == "MIGRATION_FAILED" or (action == "SAFETY_LOCK_RESOLVED" and "processKind" in pay):
            yield "missing_process_failure_receipt"
        if action == "CASH_MISMATCH_RESOLVED" and pay.get("stage") == "RECORD_COMMITTED":
            yield "missing_cash_record_committed_receipt"
        return
    if rcpt["businessRevision"] != event["businessRevision"] or rcpt["technicalRevision"] != event["technicalRevision"]:
        yield "receipt_revisions"
    if not rcpt["businessRevision"] <= rcpt["recoveryRevision"] <= rcpt["technicalRevision"]:
        yield "receipt_revision_order"
    if rcpt["kind"] == "STANDARD":
        if action in STAGES:
            yield "transition_action_with_standard_receipt"
        if action == "BUY_IN_COMMITTED" and pay.get("provenance") == "RECONSTRUCTED":
            yield "reconstructed_opening_receipt_belongs_to_cash_control"
        if action == "CASH_MISMATCH_RESOLVED" and pay.get("stage") == "RECORD_COMMITTED" and (
            rcpt["phase"] != "NON_PHYSICAL" or rcpt["intentId"] is not None or rcpt["outcome"]["kind"] != "COMMITTED"
        ):
            yield "cash_record_committed_receipt"
        if pay.get("stage") == "FINAL_RECONCILED":
            yield "final_cash_receipt_belongs_to_completed_action"
        generation = rcpt["dataGenerationId"]
        scope = f"G:{event['installationId']}:{generation}"
        bootstrap = f"B:{event['installationId']}"
        if event["requestScope"] == bootstrap and action == "HISTORICAL_GAME_RECORDED":
            if not any(
                other["payload"]["action"] == "OPENING_BALANCE_COMMITTED"
                and other["technicalRevision"] == event["technicalRevision"]
                and other["installationId"] == event["installationId"]
                and other["dataGenerationId"] == generation
                for other in main_events.values()
            ):
                yield "missing_bootstrap_main"
            scope = bootstrap
        if generation != event["dataGenerationId"] or event["requestScope"] != scope or event["requestKey"] != rcpt["commandKey"]:
            yield "receipt_scope"
        if rcpt["resultReferenceIds"] != [event["id"]]:
            yield "receipt_reference"
        outcome = rcpt["outcome"]
        error = outcome["error"]
        if error is not None and error["correlationId"] != event["correlationId"]:
            yield "error_correlation"
        if outcome["kind"] == "PROCESS_FAILED" and (
            rcpt["phase"] != "NON_PHYSICAL" or rcpt["intentId"] is not None or not error or error["retryable"]
            or not (action == "MIGRATION_FAILED" or (action == "SAFETY_LOCK_RESOLVED" and "processKind" in pay))
            or pay.get("error") != {"code": error["code"], "correlationId": error["correlationId"]}
        ):
            yield "process_failure_receipt"
        if action == "MIGRATION_FAILED" or (action == "SAFETY_LOCK_RESOLVED" and "processKind" in pay):
            if outcome["kind"] != "PROCESS_FAILED":
                yield "required_process_failure"
        if outcome["kind"] == "RECOVERY_REQUIRED" and (
            rcpt["phase"] != "PREPARED" or not error or error["code"] != "RECOVERY_REQUIRED"
            or error["details"].get("intentId") != rcpt["intentId"] or not error["recoveryRequired"]
            or error["retryable"] or error["severity"] != "ERROR"
        ):
            yield "recovery_required_receipt"
        return

    stage, identity = rcpt["transitionStage"], rcpt["transitionId"]
    if (event["transitionIndexId"], event["transitionIndexStage"]) != (identity, stage):
        yield "transition_index"
    if action not in STAGES or stage not in STAGES[action] or (pay.get("transitionId"), pay.get("transitionStage")) != (identity, stage):
        yield "transition_payload"
    if event["dataGenerationId"] != rcpt["committedGenerationId"]:
        yield "transition_generation"
    if stage == "MAIN_COMMITTED":
        installation, generation = rcpt["requestInstallationId"], rcpt["requestGenerationId"]
        scope = f"G:{installation}:{generation}" if generation is not None else f"B:{installation}"
        if event.get("requestScope") != scope or event.get("requestKey") != rcpt["commandKey"]:
            yield "transition_scope"
        return
    main = main_events.get(rcpt["mainEventId"])
    fields = ("commandId", "commandKey", "commandHash", "transitionId", "requestInstallationId",
              "requestGenerationId", "committedGenerationId")
    if (main is None or not main["receipt"] or main["receipt"].get("transitionStage") != "MAIN_COMMITTED"
        or not any(r[2:] == (main["payload"]["action"], action) for r in TRANSITIONS)
        or any(main["receipt"].get(field) != rcpt[field] for field in fields)
        or main["technicalRevision"] >= event["technicalRevision"]):
        yield "transition_main_link"
    elif action == main["payload"]["action"] and any(
        main["payload"].get(field) != value for field, value in pay.items() if field != "transitionStage"
    ):
        yield "transition_context_changed"
