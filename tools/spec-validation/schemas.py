"""Draft 2020-12 contracts for the independently verified subset of FINAL-05."""

import re
from datetime import datetime
from pathlib import Path

from jsonschema import Draft202012Validator, FormatChecker

ROOT = Path(__file__).resolve().parents[2]
SAFE = 2**53 - 1
DOCS = ROOT / "docs"


def ref(name):
    return {"$ref": f"#/$defs/{name}"}


def literal(value):
    return {"const": value}


def choice(values):
    return {"enum": values.split()}


def integer(minimum=0, maximum=SAFE):
    return {"type": "integer", "minimum": minimum, "maximum": maximum}


def string(minimum=1, maximum=None, **options):
    result = {"type": "string", "minLength": minimum, **options}
    if maximum is not None:
        result["maxLength"] = maximum
    return result


def union(*options):
    return {"oneOf": list(options)}


def array(item, **options):
    return {"type": "array", "items": item, **options}


def strict(fields, optional=()):
    return {
        "type": "object",
        "properties": fields,
        "required": [name for name in fields if name not in optional],
        "additionalProperties": False,
    }


def type_of(token):
    if token.endswith("?"):
        return union(type_of(token[:-1]), {"type": "null"})
    if token.endswith("[]"):
        return array(type_of(token[:-2]), uniqueItems=True)
    if "|" in token:
        return choice(token.replace("|", " "))
    if token.startswith("="):
        value = token[1:]
        return literal(int(value) if value.isdecimal() else value)
    return ref(token)


def obj(fields, **additions):
    return strict({
        **dict((key, type_of(value)) for key, value in (pair.split(":") for pair in fields.split())),
        **additions,
    })


def tagged(key, variants, common=""):
    return union(*(obj(f"{key}:={name} {common} {fields}") for name, fields in variants.items()))


DEFS = {
    "U": string(pattern=r"^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-4[0-9a-fA-F]{3}-[89aAbB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}(?![\s\S])"),
    "H": string(64, 64, pattern=r"^[0-9a-f]+(?![\s\S])"),
    "N": integer(),
    "P": integer(1),
    "M": integer(),
    "S": integer(-SAFE),
    "Nonzero": {"allOf": [integer(-SAFE), {"not": literal(0)}]},
    "B": {"type": "boolean"},
    "T": string(1, 2000),
    "Name": string(1, 80),
    "Text": string(),
    "K": string(1, 256, pattern=r"^[\x00-\x7f]+(?![\s\S])"),
    "UTC": string(format="utc-timestamp", pattern=r"Z(?![\s\S])"),
    "Date": string(10, 10, format="date"),
    "V": string(pattern=r"^(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)(?:-(?:0|[1-9][0-9]*|[0-9]*[A-Za-z-][0-9A-Za-z-]*)(?:\.(?:0|[1-9][0-9]*|[0-9]*[A-Za-z-][0-9A-Za-z-]*))*)?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?(?![\s\S])"),
    "Zero": literal(0),
    "True": literal(True),
    "ChipCount": obj("colorId:U quantity:N"),
    "IssuedChipCount": obj("colorId:U quantity:P"),
    "EvidenceReferenceV1": tagged("kind", {
        **dict.fromkeys(
            "LEDGER_TRANSACTION CHIP_MOVEMENT CASH_RECONCILIATION CHIP_INVENTORY AUDIT_EVENT GAME_REVISION OPERATION_INTENT".split(),
            "id:U",
        ),
        "PHYSICAL_OBSERVATION": "intentId:U observationId:U",
    }),
    "FundingProof": obj(
        "sessionId:U participantId:U playerId:U type:OPENING|REBUY source:CASH|RESERVE|MIXED "
        "receivedFactIds:U[] returnedFactIds:U[] reserveUsedCents:M allocatedCents:P cashAddedToReserveCents:M "
        "issuedChips:IssuedChipCount[] occurredAt:UTC? basis:T references:EvidenceReferenceV1[]"
    ),
    "CashControlFact": tagged("kind", {
        "OMITTED_RECEIPT": "playerId:U", "OMITTED_WITHDRAWAL": "playerId:U", "FOREIGN_CASH": "",
    }, "factId:U amountCents:P occurredAt:UTC? observedAt:UTC basis:T referenceIds:EvidenceReferenceV1[]"),
    "CashControlEvidenceInput": obj("batchId:U facts:CashControlFact[] references:EvidenceReferenceV1[] fundingProofs:FundingProof[]"),
    "FundingBinding": obj("proofIndex:N fundingId:U"),
    "CashControlAssignment": obj("factId:U entryId:U? amountCents:P"),
    "HomeBackupV1": tagged("protection", {
        "NONE": "checksum:H payload:PayloadText",
        "PASSWORD": "kdf:=PBKDF2-SHA256 iterations:=600000 salt:Salt iv:IV cipher:=AES-256-GCM payload:Ciphertext",
    }, "format:=POKER_LICZNIK_HOME_BACKUP backupVersion:=1"),
    "PayloadText": string(0),
    "Salt": string(24, 24, pattern=r"^[A-Za-z0-9+/]{21}[AQgw]==(?![\s\S])"),
    "IV": string(16, 16, pattern=r"^[A-Za-z0-9+/]{16}(?![\s\S])"),
    "Ciphertext": string(24, pattern=r"^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}[AEIMQUYcgkosw048]=|[A-Za-z0-9+/][AQgw]==)?(?![\s\S])"),
}
DEFS["CashControlFact"]["oneOf"][-1] = obj(
    "kind:=FOREIGN_CASH factId:U amountCents:P occurredAt:UTC? observedAt:UTC basis:T referenceIds:EvidenceReferenceV1[]",
    playerId={"type": "null"},
)
# DEC-542 and doc. 55 preserve typed manual evidence only for allowed purposes.
DEFS["EvidenceItemV1"] = tagged("kind", {
    "INTERNAL": "reference:EvidenceReferenceV1",
    "MANUAL": "statement:ManualEvidenceV1",
})
DEFS["FundingProvenance"] = tagged("kind", {
    "ORIGINAL": "",
    "CORRECTED": "correctionBatchId:U previousRevisionId:U previousFundingId:U? physicalIntentId:U? evidence:EvidenceItemV1[]",
    "RECONSTRUCTED": "controlId:U batchId:U",
})
FUNDING_FIELDS = (
    "fundingId:U playerId:U type:OPENING|REBUY cashReceivedCents:M cashReturnedCents:M reserveUsedCents:M "
    "allocatedCents:P cashAddedToReserveCents:M issuedChips:IssuedChipCount[] transactionIds:U[] movementIds:U[]"
)
DEFS["FundingEvent"] = {
    **obj(FUNDING_FIELDS + " confirmedAt:UTC? operationIntentId:U? provenance:FundingProvenance"),
    "allOf": [
        {
            "if": {"properties": {"provenance": {"properties": {"kind": literal(kind)}}}},
            "then": {"properties": constraints},
        }
        for kind, constraints in (
            ("ORIGINAL", {"operationIntentId": ref("U"), "confirmedAt": ref("UTC")}),
            ("RECONSTRUCTED", {"operationIntentId": {"type": "null"}}),
        )
    ],
}
DEFS["CashControlEvidenceBatch"] = obj(
    "batchId:U cause:CR03|CR04|CR05|CR06|CR08|CR09 kind:RECORD_CORRECTION|FOREIGN_CASH_RETURN "
    "facts:CashControlFact[] references:EvidenceReferenceV1[] assignments:CashControlAssignment[] fundingSessionId:U? "
    "fundingEvents:FundingEvent[] fundingProofs:FundingProof[] fundingBindings:FundingBinding[] transactionIds:U[] "
    "operationIntentId:U? reason:T confirmedAt:UTC technicalRevision:N dataGenerationId:U"
)

# DEC-557: a typed locator makes a claim traceable, but never establishes trust.
DEFS["FundingFactSource"] = obj("factId:U fundingId:U source:EvidenceReferenceV1 sourceFactId:U")
DEFS["CashControlEvidenceBatch"]["properties"]["fundingFactSources"] = array(
    ref("FundingFactSource"), minItems=1, uniqueItems=True,
)

RECORDS = {
    "players": tagged("status", {"ACTIVE": "", "ARCHIVED": "archivedAt:UTC"},
                      "id:U displayName:Name normalizedName:Name createdAt:UTC updatedAt:UTC revision:N"),
    "accounts": union(
        *(obj(f"type:={kind} id:U status:ACTIVE|CLOSED createdAt:UTC closedAt:UTC? currency:=PLN",
               ownerId={"type": "null"} if owner is None else ref("U"),
               accountKey=literal(key) if owner is None else string(pattern=f"^{key}" + DEFS["U"]["pattern"][1:])) for kind, key, owner in (
                 ("CASH", "CASH:PLN", None), ("OPENING_EQUITY", "OPENING:PLN", None),
                 ("PLAYER_RESERVE", "RESERVE:", True), ("GAME_POOL", "POOL:", True),
             ))
    ),
    "gameParticipants": tagged(
        "status", {"SELECTED": "removedAt:Null", "REMOVED": "removedAt:UTC"},
        "id:U gameId:U playerId:U playerNameSnapshot:Name position:N createdAt:UTC",
    ),
    "ledgerEntries": obj("id:U transactionId:U accountId:U signedAmountCents:Nonzero lineNumber:N"),
    "ledgerTransactions": obj(
        "id:U type:LedgerTransactionType sessionId:U? playerId:U? revisionId:U? operationIntentId:U? "
        "idempotencyKey:K payloadHash:H businessRevision:N sequenceInCommit:N createdAt:UTC effectiveAt:UTC "
        "reversalOf:U? correctionBatchId:U? reason:T? cashEffectType:NONE|CASH_IN|CASH_OUT|RECORD_CORRECTION"
    ),
    "chipSets": obj("id:U chipSetId:U version:P previousVersionId:U? colors:ColorDefinition[] configurationHash:H createdAt:UTC changeReason:T"),
    "chipMovements": obj(
        "id:U operationId:U movementKey:K sessionId:U? playerId:U? transactionId:U? operationIntentId:U? "
        "type:ChipMovementType source:MovementEndpoint destination:MovementEndpoint chipColorId:U chipSetVersionId:U "
        "quantity:P denominationCents:Denomination businessRevision:N sequenceInCommit:N createdAt:UTC reversalOf:U? reason:T?"
    ),
}
RECORDS["players"]["oneOf"][0]["properties"]["archivedAt"] = {"type": "null"}
RECORDS["players"]["oneOf"][0]["required"].append("archivedAt")
for record in ("ledgerTransactions", "chipMovements"):
    RECORDS[record]["properties"]["reversalKey"] = ref("K")
    RECORDS[record]["if"] = {"properties": {"type": literal("REVERSAL")}}
    RECORDS[record]["then"] = {"required": ["reversalKey"], "properties": {"reversalOf": ref("U")}}
    RECORDS[record]["else"] = {"not": {"required": ["reversalKey"]}, "properties": {"reversalOf": {"type": "null"}}}



def schema():
    return {
        "$schema": "https://json-schema.org/draft/2020-12/schema",
        "$id": "urn:poker-licznik-v5:final-05:schemas",
        "$defs": {**DEFS, **RECORDS},
    }



FORMATS = FormatChecker()


@FORMATS.checks("utc-timestamp", raises=ValueError)
def valid_utc_timestamp(value):
    if not isinstance(value, str):
        return True
    if not re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(?:\.[0-9]+)?Z", value):
        return False
    datetime.fromisoformat(value)
    return True


def validator(name):
    return Draft202012Validator({**schema(), "$ref": f"#/$defs/{name}"}, format_checker=FORMATS)


def assert_closed_contracts(document):
    """Catch dangling local references and open object schemas at any depth."""
    Draft202012Validator.check_schema(document)
    for name, definition in document["$defs"].items():
        if definition is True or definition == {}:
            raise ValueError(f"{name}: unrestricted definition")
    work = [document]
    while work:
        node = work.pop()
        if isinstance(node, dict):
            if "$ref" in node:
                prefix, separator, name = node["$ref"].rpartition("/")
                if prefix != "#/$defs" or not separator or name not in document["$defs"]:
                    raise ValueError(f"Unknown schema reference: {node['$ref']}")
            if node.get("type") == "object" and node.get("additionalProperties") is not False:
                raise ValueError("Object schema must explicitly reject unknown fields")
            work.extend(node.values())
        elif isinstance(node, list):
            work.extend(node)

DEFS.update({
    "ManualEvidenceV1": tagged("scope", {
        "HISTORICAL_RESULT": (
            "openingBalanceCents:S closingBalanceCents:S openingMeaning:TOTAL_GAME_CONTRIBUTION|OTHER_COMPARABLE_BALANCE "
            "closingMeaning:FINAL_CHIP_VALUE|OTHER_COMPARABLE_BALANCE confirmedNetCents:S knownOpeningContributionCents:M? "
            "knownRebuyContributionCents:M? knownTotalContributionCents:M? knownFinalValueCents:M? knownRebuyCount:N?"
        ),
        "FUNDING_RECONSTRUCTION": (
            "baseRevisionId:U previousFundingId:U? fundingType:OPENING|REBUY cashReceivedCents:M reserveUsedCents:M "
            "allocatedCents:P cashAddedToReserveCents:M cashReturnedCents:M issuedChips:IssuedChipCount[] actualConfirmedAt:UTC?"
        ),
    }, "gameId:U playerId:U basis:T confirmedAt:UTC confirmedByOperator:True"),
    "LedgerTransactionType": choice(
        "OPENING_BALANCE BUY_IN REBUY CARRY_IN RESERVE_TRANSFER GAME_SETTLEMENT CASH_WITHDRAWAL REFUND GAME_CANCELLATION REVERSAL CORRECTION"
    ),
    "MovementEndpoint": choice("AVAILABLE IN_GAME DISABLED MISSING EXTERNAL"),
    "ChipMovementType": choice(
        "INITIAL_STOCK INITIAL_DEAL REBUY_ISSUE EXCHANGE_IN EXCHANGE_OUT PLAYER_REMOVAL_RETURN SETTLEMENT_RETURN "
        "CANCELLATION_RETURN STOCK_ADD STOCK_REMOVE STOCK_DISABLE STOCK_ENABLE STOCK_MISSING STOCK_FOUND INVENTORY_ADJUSTMENT REVERSAL"
    ),
    "Denomination": integer(5, 10000),
    "Percent": {"type": "number", "minimum": 0, "maximum": 100},
    "StockThreshold": tagged("kind", {"PERCENT": "percent:Percent", "COUNT": "quantity:N"}),
    "ColorDefinition": obj(
        "colorId:U displayName:ColorName displayColor:RGB denominationCents:Denomination displayOrder:N "
        "status:ACTIVE|DISABLED|ARCHIVED lowStockThreshold:StockThreshold createdAt:UTC archivedAt:UTC?"
    ),
    "ColorName": string(1, 40),
    "RGB": string(7, 7, pattern=r"^#[0-9A-Fa-f]{6}(?![\s\S])"),
    "ChipSetSnapshot": obj("chipSetId:U chipSetVersionId:U configurationHash:H colors:ColorDefinition[]"),
    "GameVerification": obj(
        "status:VERIFIED|UNVERIFIED|PENDING source:OPERATIONAL_LEDGER|HISTORICAL_MANUAL verifiedAt:UTC? reason:T? evidenceItems:EvidenceItemV1[]"
    ),
    "DataCompleteness": obj(
        "openingKnown:B rebuyKnown:B totalContributionKnown:B finalValueKnown:B finalChipsKnown:B netResultKnown:B fundingDetailsKnown:B"
    ),
    "Totals": obj(
        "participantCount:N openingContributionCents:M? rebuyContributionCents:M? totalContributionCents:M? "
        "finalValueCents:M? netResultCents:S? rebuyCount:N?"
    ),
    "OperationalTotals": obj(
        "participantCount:N openingContributionCents:M rebuyContributionCents:M totalContributionCents:M "
        "finalValueCents:M netResultCents:S rebuyCount:N"
    ),
    "HistoricalBalances": obj("openingBalanceCents:S closingBalanceCents:S"),
})
PARTICIPANT_FIELDS = (
    "playerId:U playerNameSnapshot:Name openingContributionCents:M? rebuyContributionCents:M? totalContributionCents:M? "
    "openingCashReceivedCents:M? openingCarryCents:M? rebuyCount:N? finalChips:ChipCount[]? finalValueCents:M? "
    "netResultCents:S? dataCompleteness:DataCompleteness"
)
DEFS.update({
    "OperationalParticipant": obj(PARTICIPANT_FIELDS.replace("?", "")),
    "HistoricalParticipant": obj(PARTICIPANT_FIELDS + " historicalBalances:HistoricalBalances"),
    "GameSnapshotV1": tagged("origin", {
        "OPERATIONAL": (
            "chipSet:ChipSetSnapshot startingLimitCents:M participants:OperationalParticipant[] fundingEvents:FundingEvent[] "
            "totals:OperationalTotals startedAt:UTC completedAt:UTC"
        ),
        "HISTORICAL": (
            "chipSet:ChipSetSnapshot? startingLimitCents:M? participants:HistoricalParticipant[] fundingEvents:FundingEvent[]? "
            "totals:Totals startedAt:UTC? completedAt:UTC?"
        ),
    }, "snapshotSchemaVersion:=1 gameId:U sessionId:U gameNumber:P gameDate:Date verification:GameVerification ledgerTransactionIds:U[] chipMovementIds:U[]"),
})
operational, historical = DEFS["GameSnapshotV1"]["oneOf"]
operational["properties"]["participants"].update(minItems=2, maxItems=12)
historical["properties"].update(
    fundingEvents={"type": "null"},
    ledgerTransactionIds=array(ref("U"), maxItems=0),
    chipMovementIds=array(ref("U"), maxItems=0),
)
RECORDS.update({
    "games": obj(
        "id:U sessionId:U gameNumber:P gameDate:Date origin:OPERATIONAL|HISTORICAL status:PREPARATION|IN_PROGRESS|COUNTING|COMPLETED "
        "createdAt:UTC startedAt:UTC? completedAt:UTC? chipSetVersionId:U? chipSetSnapshot:ChipSetSnapshot? startingLimitCents:M? "
        "currentRevisionId:U? revisionNumber:N verificationStatus:VERIFIED|UNVERIFIED|PENDING"
    ),
    "gameRevisions": obj(
        "id:U gameId:U revisionNumber:P previousRevisionId:U? revisionType:INITIAL|CORRECTION|HISTORICAL "
        "snapshot:GameSnapshotV1 snapshotHash:H snapshotSchemaVersion:=1 correctionBatchId:U? createdAt:UTC reason:T?"
    ),
    "backupHistory": obj(
        "id:U backupType:LOCAL|EXTERNAL|TRANSFER databaseId:U sourceInstallationId:U dataGenerationId:U businessRevision:N "
        "technicalRevision:N recoveryRevision:N schemaVersion:P formatVersion:=1 environment:TEST|PROD checksum:H fileSize:FileSize "
        "fileName:FileName? protection:NONE|PASSWORD status:GENERATED|EXPORTED|VERIFIED|FAILED createdAt:UTC exportedAt:UTC? "
        "verifiedAt:UTC? errorCode:DomainErrorCode?"
    ),
    "deviceTransfers": obj(
        "id:U databaseId:U sourceInstallationId:U targetInstallationId:U? sourceEpoch:N targetEpoch:N backupId:U? checksum:H? "
        "transferType:PLANNED|EMERGENCY status:PREPARING|RETIRED|EXPORTED|VERIFIED|RECOVERY_PENDING|ACTIVATED|CANCELLED "
        "sourceBusinessRevision:N sourceDataGenerationId:U sourceRecoveryRevision:N cashReconciliationId:U? chipInventoryId:U? "
        "createdAt:UTC updatedAt:UTC sourceRetiredAt:UTC? activatedAt:UTC? completedAt:UTC? reason:T?"
    ),
})
DEFS.update({
    "FileSize": integer(1, 256 * 1024**2),
    "FileName": string(pattern=r"^[^/\\\x00-\x1f]+(?![\s\S])", **{"not": choice(". ..")}),
    "DomainErrorCode": choice(
        "VALIDATION_FAILED UNKNOWN_CONTRACT_VERSION DATA_INVALID REVISION_CONFLICT GENERATION_MISMATCH FENCING_TOKEN_MISMATCH "
        "AUTHORITY_DENIED IDEMPOTENCY_CONFLICT INSUFFICIENT_RESERVE INSUFFICIENT_CHIPS CASH_MISMATCH CHIP_COLOR_MISMATCH "
        "ACTIVE_INTENT_EXISTS RECOVERY_REQUIRED BACKUP_AUTHENTICATION_FAILED BACKUP_LIMIT_EXCEEDED BACKUP_CHECKSUM_MISMATCH "
        "TRANSFER_TARGET_MISMATCH MIGRATION_FAILED SOLVER_STALE_RESULT SOLVER_INVALID_RESULT STORAGE_QUOTA_EXCEEDED TRANSACTION_ABORTED"
    ),
})
