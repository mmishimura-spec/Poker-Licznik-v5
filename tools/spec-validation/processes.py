"""Migration history and independently checkable comparison summaries."""

from audit import SETTINGS
from schemas import DEFS, RECORDS, array, choice, obj, ref, tagged, union

MIGRATION_CHECKS = (
    "SCHEMA IDENTITY ACCOUNT_BALANCES LEDGER SESSION_RESULTS REVISION_HISTORY CHIP_STOCK CHIP_MOVEMENTS INTENTS AUDIT "
    "CONTROLS AUTHORITY REFERENCES SETTINGS OTHER_PRESERVED_RECORDS"
).split()
DEFS.update({
    # There is no compiled migration adapter on current main.
    "MigrationKey": False,
    "ComparisonCoverage": obj("sourceCount:N targetCount:N comparedCount:N mismatchCount:N complete:B"),
    "Bucket": choice("AVAILABLE IN_GAME DISABLED MISSING"),
    "SettingKey": {"enum": list(SETTINGS)},
    "SafeRecordKey": union(
        obj("kind:=ROOT"), obj("kind:=SETTING key:SettingKey"), obj("kind:=UUID id:U"),
        obj("kind:=COMPOSITE bucket:Bucket?", ids=array(ref("U"), minItems=1, maxItems=3)),
    ),
    "MigrationMismatch": obj("table:TableName key:SafeRecordKey? rule:MISSING|EXTRA|VALUE_CHANGED|REFERENCE|ORDER|INVARIANT"),
    "MigrationCheckId": {"enum": MIGRATION_CHECKS},
    "MigrationCheck": obj(
        "checkId:MigrationCheckId status:PASS|FAIL|NOT_EVALUATED sourceCount:N targetCount:N comparedCount:N mismatchCount:N firstMismatch:MigrationMismatch?"
    ),
    "FinancialComparisonSummary": obj(
        "cashBeforeCents:M cashAfterCents:M accountBalances:ComparisonCoverage sessionBalances:ComparisonCoverage "
        "playerResults:ComparisonCoverage colorCounts:ComparisonCoverage"
    ),
    "MigrationDescriptorV1": obj(
        "descriptorVersion:=1 migrationKey:MigrationKey fromSchemaVersion:P toSchemaVersion:P minimumAppVersion:V requiresBackup:True "
        "financialImpact:NONE|REPRESENTATION_ONLY validationProfile:=HOME_FULL migrationHash:H"
    ),
    "MigrationValidationResultV1": obj(
        "validationVersion:=1 migrationKey:MigrationKey valid:B sourceSchemaVersion:P targetSchemaVersion:P checks:MigrationCheck[] "
        "financialComparison:FinancialComparisonSummary completedAt:UTC"
    ),
    "MigrationProcessBinding": obj(
        "commandId:U commandKey:K commandHash:H installationId:U databaseId:U dataGenerationId:U authorityEpoch:N "
        "sourceSchemaVersion:P targetSchemaVersion:P sourceAppVersion:V targetAppVersion:V protectedBranch:ProtectedBranch "
        "createdAt:UTC startEventId:U startRevisions:StartRevisions"
    ),
})
RECORDS["migrationHistory"] = union(
    obj("id:U migrationType:=INITIALIZATION migrationKey:=INITIALIZATION source:=HISTORICAL_MANUAL fromSchemaVersion:Null "
        "toSchemaVersion:P historicalGameId:U backupId:Null status:=COMMITTED startedAt:UTC migratedAt:UTC validationResult:Null errorCode:Null"),
    tagged("status", {
        "STARTED": "migratedAt:Null validationResult:Null errorCode:Null",
        "COMMITTED": "migratedAt:UTC validationResult:MigrationValidationResultV1 errorCode:Null successKey:MigrationKey",
        "FAILED": "migratedAt:Null validationResult:MigrationValidationResultV1? errorCode:DomainErrorCode",
    }, "id:U migrationType:=SCHEMA migrationKey:MigrationKey source:MigrationKey fromSchemaVersion:P toSchemaVersion:P "
       "historicalGameId:Null backupId:U startedAt:UTC descriptor:MigrationDescriptorV1 processBinding:MigrationProcessBinding"),
)
DEFS["TableName"] = {"enum": sorted(RECORDS)}


def comparison_errors(report):
    checks = report["checks"]
    if sorted(row["checkId"] for row in checks) != sorted(MIGRATION_CHECKS):
        yield "migration_coverage_checks"
    for row in checks:
        if row["mismatchCount"] > row["comparedCount"] or row["comparedCount"] > row["sourceCount"] + row["targetCount"]:
            yield "migration_check_counts"
        if row["status"] == "PASS" and (
            row["sourceCount"] != row["targetCount"] or row["comparedCount"] != row["sourceCount"]
            or row["mismatchCount"] or row["firstMismatch"] is not None
        ):
            yield "migration_false_pass"
    finance = report["financialComparison"]
    full = finance["cashBeforeCents"] == finance["cashAfterCents"]
    for field in ("accountBalances", "sessionBalances", "playerResults", "colorCounts"):
        row = finance[field]
        full &= row["complete"] and row["sourceCount"] == row["targetCount"] == row["comparedCount"] and row["mismatchCount"] == 0
    checks_pass = len(checks) == len(MIGRATION_CHECKS) and all(row["status"] == "PASS" for row in checks)
    if report["valid"] != (full and checks_pass):
        yield "migration_false_valid"
