"""Structural and arithmetic checks for cash and chip controls."""

from schemas import DEFS, RECORDS, array, choice, obj, ref, tagged

CASH_DENOMINATIONS = (1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000)
CONTROL_OBSERVATION_REVISION = "dataGenerationId:U businessRevision:N technicalRevision:N"
CASH_TRIGGERS = "INITIALIZATION BEFORE_GAME AFTER_GAME MANUAL AFTER_INTERRUPTION CORRECTION RESTORE TRANSFER"
CHIP_COLUMNS = "available inGame disabled missing".split()
CASH_RESOLUTIONS = {
    "CR01": {"RECOUNT"}, "CR02": {"INTENT_RECOVERY"}, "CR03": {"RECONSTRUCT"}, "CR04": {"RECONSTRUCT"},
    "CR05": {"REVERSE_AND_CORRECT"}, "CR06": {"REVERSE_DUPLICATE"}, "CR07": {"SHORTAGE_FOUND", "SHORTAGE_REPLENISHED"},
    "CR08": {"RECONSTRUCT", "FOREIGN_CASH_RETURNED"}, "CR09": {"RECONSTRUCT", "INTENT_RECOVERY"}, "CR10": set(),
}
DEFS.update({
    "CashTrigger": choice(CASH_TRIGGERS),
    "ChipTrigger": choice(CASH_TRIGGERS + " CHIP_CONFIGURATION COLOR_MISMATCH"),
    "CashCause": {"enum": list(CASH_RESOLUTIONS)},
    "CashResolution": {"enum": sorted(set.union(*CASH_RESOLUTIONS.values()))},
    "Status": choice("PENDING MATCHED MISMATCH RESOLVED"),
    "CashDenomination": {"enum": list(CASH_DENOMINATIONS)},
    "CashCountLine": obj("denominationCents:CashDenomination quantity:N"),
    "CashCount": tagged("kind", {"TOTAL": "", "DENOMINATIONS": "denominations:CashCountLines"}, "totalCents:M"),
    "CashCountLines": array(ref("CashCountLine"), minItems=15, maxItems=15, uniqueItems=True),
    "CashObservation": obj(f"observationId:U countedAt:UTC count:CashCount expectedCashCents:M differenceCents:S reason:T? {CONTROL_OBSERVATION_REVISION}"),
    "InventoryColorCount": obj("colorId:U available:N inGame:N disabled:N missing:N"),
    "InventoryDifference": obj("colorId:U available:S inGame:S disabled:S missing:S"),
    "InventoryObservation": obj(
        "observationId:U chipSetVersionId:U countedAt:UTC counts:InventoryColorCount[] expectedCounts:InventoryColorCount[] reason:T? "
        + CONTROL_OBSERVATION_REVISION
    ),
    "ChipControlCause": choice("COUNT_ERROR INTERRUPTED_OPERATION UNRECORDED_EXCHANGE CONFIRMED_LOSS FOUND DAMAGED RESTORED "
                              "STOCK_ADDED STOCK_REMOVED RECORD_ERROR UNKNOWN"),
})
RECORDS.update({
    "cashReconciliations": obj(
        "id:U sessionId:U? trigger:CashTrigger businessRevision:N dataGenerationId:U expectedCashCents:M actualCashCents:M? "
        "differenceCents:S? count:CashCount? status:Status causeCode:CashCause? reason:T? resolutionType:CashResolution? "
        "resolutionTransactionIds:U[] operationIntentIds:U[] resolutionEvidence:CashControlEvidenceBatch[] finalExpectedCashCents:M? "
        "finalActualCashCents:M? observations:CashObservation[] createdAt:UTC resolvedAt:UTC?"
    ),
    "chipInventories": obj(
        "id:U chipSetId:U chipSetVersionId:U sessionId:U? trigger:ChipTrigger businessRevision:N dataGenerationId:U "
        "expectedCounts:InventoryColorCount[] actualCounts:InventoryColorCount[]? differences:InventoryDifference[]? "
        "finalCounts:InventoryColorCount[]? status:Status causeCodes:ChipControlCause[] reason:T? movementIds:U[] "
        "operationIntentIds:U[] observations:InventoryObservation[] createdAt:UTC completedAt:UTC?"
    ),
})


def cash_count_errors(count):
    if count["kind"] == "DENOMINATIONS":
        lines = count["denominations"]
        if sorted(line["denominationCents"] for line in lines) != list(CASH_DENOMINATIONS):
            yield "cash_denomination_set"
        if count["totalCents"] != sum(line["denominationCents"] * line["quantity"] for line in lines):
            yield "cash_denomination_sum"



def observation_order_errors(control):
    previous_business = control["businessRevision"]
    previous_technical = -1
    for row in control["observations"]:
        if row["dataGenerationId"] != control["dataGenerationId"]:
            yield "control_observation_generation"
        if not previous_business <= row["businessRevision"] <= row["technicalRevision"] or row["technicalRevision"] <= previous_technical:
            yield "control_observation_order"
        previous_business, previous_technical = row["businessRevision"], row["technicalRevision"]

def cash_control_errors(control):
    status = control["status"]
    observations = control["observations"]
    yield from observation_order_errors(control)
    complete = status in {"MATCHED", "RESOLVED"}
    terminal = [control[key] for key in ("finalExpectedCashCents", "finalActualCashCents", "resolvedAt")]
    if (complete and any(value is None for value in terminal)) or (not complete and any(value is not None for value in terminal)):
        yield "cash_terminal_fields"
    keys = [observation["observationId"] for observation in observations]
    if len(set(keys)) != len(keys):
        yield "duplicate_cash_observation"
    for observation in observations:
        yield from cash_count_errors(observation["count"])
        if observation["differenceCents"] != observation["count"]["totalCents"] - observation["expectedCashCents"]:
            yield "cash_observation_difference"
    if status == "PENDING":
        if observations or any(control[key] is not None for key in ("count", "actualCashCents", "differenceCents")):
            yield "cash_pending_observation"
        return
    if not observations:
        yield "cash_missing_observation"
        return
    first, last = observations[0], observations[-1]
    if (control["count"], control["actualCashCents"], control["differenceCents"]) != (
        first["count"], first["count"]["totalCents"], first["differenceCents"]
    ):
        yield "cash_first_observation_changed"
    if complete and (
        last["differenceCents"] != 0 or terminal[:2] != [last["expectedCashCents"], last["count"]["totalCents"]]
    ):
        yield "cash_terminal_not_matched"
    if status == "MATCHED" and (len(observations) != 1 or first["differenceCents"] != 0):
        yield "cash_initial_not_matched"
    if status == "MISMATCH" and first["differenceCents"] == 0:
        yield "cash_mismatch_without_difference"
    if status == "RESOLVED" and (
        len(observations) < 2 or first["differenceCents"] == 0 or not control["reason"]
        or control["resolutionType"] not in CASH_RESOLUTIONS.get(control["causeCode"], set())
    ):
        yield "cash_invalid_resolution"


def chip_control_errors(control):
    status = control["status"]
    observations = control["observations"]
    yield from observation_order_errors(control)
    complete = status in {"MATCHED", "RESOLVED"}
    terminal = [control["finalCounts"], control["completedAt"]]
    if (complete and any(value is None for value in terminal)) or (not complete and any(value is not None for value in terminal)):
        yield "chip_terminal_fields"
    if len({item["observationId"] for item in observations}) != len(observations):
        yield "duplicate_chip_observation"
    for item in observations:
        if item["chipSetVersionId"] != control["chipSetVersionId"]:
            yield "chip_observation_version"
        expected = {row["colorId"]: row for row in item["expectedCounts"]}
        actual = {row["colorId"]: row for row in item["counts"]}
        if len(expected) != len(item["expectedCounts"]) or len(actual) != len(item["counts"]) or expected.keys() != actual.keys():
            yield "chip_observation_colors"
    if status == "PENDING":
        if observations or control["actualCounts"] is not None or control["differences"] is not None:
            yield "chip_pending_observation"
        return
    if not observations:
        yield "chip_missing_observation"
        return
    first, last = observations[0], observations[-1]
    first_expected = {row["colorId"]: row for row in first["expectedCounts"]}
    first_actual = {row["colorId"]: row for row in first["counts"]}
    if first_expected.keys() != first_actual.keys():
        return
    differences = {
        color: {column: row[column] - first_expected[color][column] for column in CHIP_COLUMNS}
        for color, row in first_actual.items()
    }
    recorded = {row["colorId"]: {column: row[column] for column in CHIP_COLUMNS} for row in control["differences"] or []}
    if first["counts"] != control["actualCounts"] or recorded != differences or len(recorded) != len(control["differences"] or []):
        yield "chip_first_observation_changed"
    last_expected = {row["colorId"]: row for row in last["expectedCounts"]}
    last_actual = {row["colorId"]: row for row in last["counts"]}
    differs = any(amount for row in differences.values() for amount in row.values())
    if complete and (last_expected != last_actual or control["finalCounts"] != last["counts"]):
        yield "chip_terminal_not_matched"
    if status == "MATCHED" and (differs or len(observations) != 1):
        yield "chip_initial_not_matched"
    if status == "MISMATCH" and not differs:
        yield "chip_mismatch_without_difference"
    if status == "RESOLVED" and (
        not differs or len(observations) < 2 or not control["causeCodes"] or "UNKNOWN" in control["causeCodes"] or not control["reason"]
    ):
        yield "chip_invalid_resolution"
