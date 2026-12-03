"""Structural contracts for preparations, physical effects and recovery."""

from audit import table
from schemas import DEFS, RECORDS, array, choice, integer, literal, obj, ref, tagged

DEFS.update({
    "StockQuantity": integer(0, 100000),
    "ChipCount": obj("colorId:U quantity:StockQuantity"),
    "IssuedChipCount": obj("colorId:U quantity:IssuedQuantity"),
    "IssuedQuantity": integer(1, 100000),
    "AllocationChip": obj("colorId:U count:StockQuantity"),
    "AllocationRow": obj("playerId:U chips:AllocationChip[] allocatedCents:M unallocatedCents:M"),
    "AcceptedSolverStatus": choice("EXACT_OPTIMAL EXACT_FEASIBLE PARTIAL_OPTIMAL PARTIAL_FEASIBLE"),
    "AcceptedAllocationV1": tagged("source", {
        "SOLVER": "solverVersion:V solverStatus:AcceptedSolverStatus",
        "MANUAL": "solverVersion:Null solverStatus:Null",
    }, "allocationId:U inputHash:H planHash:H allocation:AllocationRow[] partialAccepted:B partialAcceptanceReason:T? acceptedAt:UTC"),
    "PlayerTarget": obj("playerId:U targetCents:StartingMoney"),
    "SolverColor": obj(
        "colorId:U denominationCents:Denomination availableCount:StockQuantity workingStockCount:StockQuantity reserveThresholdCount:StockQuantity"
    ),
    "BudgetTime": integer(1, 5000),
    "BudgetMemory": integer(1, 67108864),
    "BudgetWork": integer(1, 2000000),
    "SolverBudget": obj("maxTimeMs:BudgetTime maxMemoryBytes:BudgetMemory maxWorkUnits:BudgetWork"),
    "SolverInputV1": tagged("mode", {"START": "", "REBUY": ""},
        "requestId:U contractVersion:=1 solverVersion:V workUnitVersion:=1 databaseId:U dataGenerationId:U installationId:U "
        "authorityEpoch:N businessRevision:N draftRevision:N? sessionId:U gameNumber:P chipSetVersionId:U "
        "players:PlayerTarget[] colors:SolverColor[] profile:StartProfile budget:SolverBudget inputHash:H"),
    "StartPlanPlayer": obj(
        "participantId:U playerId:U fundingId:U reserveBeforeCents:M cashOfferedCents:M targetCents:P allocatedCents:P issuedChips:ChipCount[]"
    ),
    "StartExecutionPlanV1": obj("version:=1 sessionId:U allocation:AcceptedAllocationV1 input:SolverInputV1 players:StartPlanPlayer[]"),
    "FundingProposal": obj("playerId:U proposedCashCents:M? proposedTargetCents:M?"),
    "PreparationDraft": obj(
        "kind:=PREPARATION payloadSchemaVersion:=1 gameDate:Date selectedPlayerIds:U[] fundingProposals:FundingProposal[] "
        "acceptedAllocation:AcceptedAllocationV1? startExecutionPlan:StartExecutionPlanV1?"
    ),
    "DraftChipCount": obj("colorId:U quantity:StockQuantity?"),
    "DraftCount": obj("participantId:U counts:DraftChipCount[]"),
    "CountingDraft": obj(
        "kind:=COUNTING payloadSchemaVersion:=1 counts:DraftCount[] completedPlayerIds:U[] countingStartedAt:UTC"
    ),
    "CorrectionParticipantProposal": obj("playerId:U finalChips:DraftChipCount[]?"),
    "FundingProposalValues": obj(
        "playerId:U type:OPENING|REBUY cashReceivedCents:M? reserveUsedCents:M? allocatedCents:M? "
        "cashAddedToReserveCents:M? cashReturnedCents:M? issuedChips:DraftChipCount[]? evidence:EvidenceItemV1[]"
    ),
    "FundingCorrectionProposal": tagged("action", {
        "KEEP": "previousFundingId:U", "REMOVE": "previousFundingId:U", "REPLACE": "previousFundingId:U values:FundingProposalValues",
        "RECONSTRUCT": "values:FundingProposalValues",
    }),
    "CorrectionProposalV1": obj("gameDate:Date? participants:CorrectionParticipantProposal[] funding:FundingCorrectionProposal[]"),
    "CorrectionDraft": obj(
        "kind:=CORRECTION payloadSchemaVersion:=1 baseGameRevisionId:U baseSnapshotHash:H proposal:CorrectionProposalV1 "
        "reason:T? correctionMode:CorrectionMode"
    ),
    "StartPlanRef": tagged("kind", {
        "FIRST": "startExecutionPlan:StartExecutionPlanV1", "CONTINUATION": "firstIntentId:U firstPlanHash:H",
    }),
    "FinalCount": obj("participantId:U counts:ChipCount[]"),
    "RefundChoice": obj("fundingId:U action:REFUND|KEEP"),
    "FundingClosure": tagged("action", {"REFUND": "refundedCashCents:M", "KEEP": "refundedCashCents:=0"},
                             "fundingId:U transactionIds:U[] movementIds:U[]"),
    "StockAction": choice("STOCK_ADD STOCK_REMOVE STOCK_DISABLE STOCK_ENABLE STOCK_MISSING STOCK_FOUND"),
    "StockMovementCount": obj("colorId:U quantity:P source:MovementEndpoint destination:MovementEndpoint"),
    "PlannedLine": obj("entryId:U accountId:U signedAmountCents:Nonzero lineNumber:N"),
    "PlannedTransaction": obj(
        "transactionId:U type:LedgerTransactionType sessionId:U? playerId:U? revisionId:U? reversalOf:U? correctionBatchId:U? "
        "cashEffectType:NONE|CASH_IN|CASH_OUT|RECORD_CORRECTION reason:T? idempotencyKey:K",
        entries=array(ref("PlannedLine"), minItems=2, uniqueItems=True),
    ),
    "PlannedMovement": obj(
        "movementId:U movementPlanId:U? movementKey:K operationId:U type:ChipMovementType sessionId:U? playerId:U? transactionId:U? "
        "chipColorId:U chipSetVersionId:U quantity:P denominationCents:Denomination source:MovementEndpoint destination:MovementEndpoint "
        "reversalOf:U? reason:T?"
    ),
    "ReferencedBalance": obj("accountId:U balanceCents:M"),
    "ReferencedStock": obj("colorId:U chipSetVersionId:U bucket:AVAILABLE|IN_GAME|DISABLED|MISSING quantity:N"),
    "CommonPlan": obj(
        "cashBeforeCents:M accountBalances:ReferencedBalance[] stock:ReferencedStock[] "
        "transactions:PlannedTransaction[] movements:PlannedMovement[] fundingIds:U[] closingFundingIds:U[]"
    ),
})

for option, low, high in zip(DEFS["SolverInputV1"]["oneOf"], (2, 1), (12, 1)):
    option["properties"].update(
        players=array(ref("PlayerTarget"), minItems=low, maxItems=high, uniqueItems=True),
        colors=array(ref("SolverColor"), minItems=1, maxItems=12, uniqueItems=True),
    )
RECORDS["gameDrafts"] = tagged("state", {
    "PREPARATION": "payload:PreparationDraft baseGameRevisionId:Null",
    "COUNTING": "payload:CountingDraft baseGameRevisionId:Null",
    "CORRECTION": "payload:CorrectionDraft baseGameRevisionId:U",
}, "gameId:U draftId:U draftRevision:N baseBusinessRevision:N payloadSchemaVersion:=1 updatedAt:UTC lastWrite:LastWrite?")

CASH_MOVE = "direction:CASH_IN|CASH_OUT amountCents:P playerId:U? fundingId:U?"
CHIP_MOVE = "colorId:U chipSetVersionId:U denominationCents:Denomination quantity:P source:MovementEndpoint destination:MovementEndpoint playerId:U?"
MOVE_ORIGIN = {"PLANNED": "movementPlanId:U reason:T?", "UNPLANNED": "movementPlanId:Null reason:T"}
OBSERVATION_FIELDS = (
    "observationId:U observedAt:UTC cashInCents:M? cashOutCents:M? chipMovements:ObservedChipMovement[]? "
    "cashMovements:ObservedCashMovement[]? confirmedByOperator:B reason:T? effect:FULL|PARTIAL|NONE|UNKNOWN"
)
DEFS.update({
    "CashMovementPlan": obj(f"movementPlanId:U {CASH_MOVE}"),
    "MovementPlan": obj(f"movementPlanId:U {CHIP_MOVE}"),
    "PhysicalEffectPlan": obj("cashInCents:M cashOutCents:M cashMovements:CashMovementPlan[] chipMovements:MovementPlan[]"),
    "ObservedCashMovement": tagged("kind", MOVE_ORIGIN, f"observationMovementId:U {CASH_MOVE}"),
    "ObservedChipMovement": tagged("kind", MOVE_ORIGIN, f"observationMovementId:U {CHIP_MOVE}"),
    "PhysicalObservationInput": obj(OBSERVATION_FIELDS),
    "PhysicalObservation": obj(OBSERVATION_FIELDS + " dataGenerationId:U technicalRevision:N"),
    "Scope": tagged("kind", {"ORIGINAL": "", "STEP": "stepId:U"}, "intentId:U"),
    "SelectedObservation": obj("scope:Scope observationId:U"),
    "RecoveryAction": choice("FINISH REVERSE_PHYSICAL"),
    "RecoveryStep": obj(
        "stepId:U version:=1 sequence:P action:RecoveryAction status:PREPARED|PHYSICAL_CONFIRMED|RECOVERY_REQUIRED|CANCELLED "
        "plannedEffect:PhysicalEffectPlan observations:PhysicalObservation[] createdAt:UTC confirmedAt:UTC? reason:T"
    ),
    "FactRef": obj("observationId:U observationMovementId:U"),
    "CashCompensation": obj("inFact:FactRef outFact:FactRef amountCents:P"),
    "ChipCompensation": obj("firstFact:FactRef oppositeFact:FactRef quantity:P"),
    "CashAssignment": tagged("kind", {
        "LEDGER": "entryId:U", "NON_LEDGER": "controlId:U reason:T",
    }, "fact:FactRef amountCents:P"),
    "ChipAssignment": obj("fact:FactRef quantity:P movementId:U"),
    "Counterpart": obj("entryId:U amountCents:P"),
    "CashSourceAllocation": obj("fact:FactRef cashEntryId:U amountCents:P playerId:U? fundingId:U? counterparts:Counterpart[]"),
    "ResolutionEvidence": obj(
        "selectedObservations:SelectedObservation[] cashInCents:M cashOutCents:M cashCompensations:CashCompensation[] "
        "chipCompensations:ChipCompensation[] cashAssignments:CashAssignment[] chipAssignments:ChipAssignment[] "
        "ledgerTransactionIds:U[] chipMovementIds:U[] cashSourceAllocations:CashSourceAllocation[]"
    ),
    "RecoveryResolution": choice("COMMIT_FULL COMMIT_PARTIAL CANCEL_NO_NET_EFFECT"),
})

# DEC-558: capture fact membership with the observation. A resolver may
# select those boundaries, but cannot supply new membership.
DEFS["ObservedExchangeBoundary"] = obj(
    "exchangeId:U", movementIds=array(ref("U"), minItems=1, uniqueItems=True),
)
for name in ("PhysicalObservationInput", "PhysicalObservation"):
    DEFS[name]["properties"]["exchangeBoundaries"] = array(
        ref("ObservedExchangeBoundary"), minItems=1, uniqueItems=True,
    )
DEFS["ResolutionEvidence"]["properties"]["exchangeIds"] = array(ref("U"), minItems=1, uniqueItems=True)

OPERATION_ROWS = table("60-final-02-operation-and-control-contracts.md", 2)
OPERATION_VARIANTS = {}
for action, fields in OPERATION_ROWS:
    fields = fields.split(" (", 1)[0].replace("literal PHYSICAL_CORRECTION", "=PHYSICAL_CORRECTION")
    fields = fields.replace("cause:CR08", "cause:=CR08").replace("/", "|").replace(",", " ")
    OPERATION_VARIANTS[action] = fields
DEFS["OperationType"] = {"enum": list(OPERATION_VARIANTS)}
DEFS["OperationPayload"] = tagged("kind", OPERATION_VARIANTS, "planData:CommonPlan")
RECORDS["operationIntents"] = obj(
    "id:U idempotencyKey:K planHash:H operationType:OperationType sessionId:U? playerId:U? status:IntentStatus "
    "expectedBusinessRevision:N intentRevision:P dataGenerationId:U authorityEpoch:N amountCents:M? plan:PhysicalEffectPlan "
    "payload:OperationPayload observations:PhysicalObservation[] recoverySteps:RecoveryStep[] selectedObservations:SelectedObservation[] "
    "resolutionEvidence:ResolutionEvidence? committedTransactionIds:U[] committedMovementIds:U[] terminalFundingEvents:FundingEvent[] "
    "fundingClosures:FundingClosure[] resolutionType:RecoveryResolution? resolutionReason:T? createdAt:UTC confirmedAt:UTC? resolvedAt:UTC?"
)
RECORDS["operationIntents"]["properties"]["activeSlot"] = literal("ACTIVE")
RECORDS["operationIntents"].update({
    "if": {"properties": {"status": choice("PREPARED PHYSICAL_CONFIRMED RECOVERY_REQUIRED")}},
    "then": {"required": ["activeSlot"]},
    "else": {"not": {"required": ["activeSlot"]}},
})
