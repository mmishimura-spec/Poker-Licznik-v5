"""Structural tests at the published contract entry points."""

from copy import deepcopy
import unittest

import contracts
from audit import AUDIT_ROWS, ERROR_ROWS, receipt_errors
from commands import COMMAND_ROWS, check_inventory
from domain import INDEXES
from schemas import DEFS, RECORDS, assert_closed_contracts, schema, validator

UUID = "c682e420-53b8-4d38-a109-4f4a6c76ea99"
TS = "2026-12-02T18:00:00.000Z"
H = "0" * 64
PRIMITIVES = {
    "U": UUID, "H": H, "K": "test-key", "T": "Dowód syntetyczny", "Text": "test", "Name": "Żaneta",
    "ColorName": "Niebieski", "RGB": "#ccdd00", "UTC": TS, "Date": "2026-12-02", "V": "5.0.0",
    "Salt": "A" * 22 + "==", "IV": "A" * 16, "Ciphertext": "YQ" * 12,
    "FileName": "test.pokerbackup", "SafeFieldPath": "game.id",
}


def synthesize(node):
    if node is False:
        raise ValueError("uninhabited schema")
    if "$ref" in node:
        name = node["$ref"].split("/")[-1]
        return PRIMITIVES[name] if name in PRIMITIVES else synthesize(DEFS.get(name, RECORDS.get(name)))
    if "const" in node:
        return node["const"]
    if "enum" in node:
        return node["enum"][0]
    if "oneOf" in node:
        return synthesize(node["oneOf"][0])
    if "allOf" in node and "type" not in node:
        if node is DEFS["Nonzero"]:
            return 1
        raise ValueError("allOf needs a fixture")
    kind = node["type"]
    if kind == "object":
        result = {key: synthesize(node["properties"][key]) for key in node["required"]}
        if "activeSlot" in node["properties"]:
            result["activeSlot"] = "ACTIVE"
        if "reversalOf" in result and "reversalKey" in node["properties"]:
            result["reversalOf"] = None
        return result
    if kind == "array":
        values = [synthesize(node["items"]) for _ in range(node.get("minItems", 0))]
        if values and node["items"] in ({"$ref": "#/$defs/PlayerTarget"}, {"$ref": "#/$defs/OperationalParticipant"}):
            values[-1]["playerId"] = "0682e420-53b8-4d38-a109-4f4a6c76ea99"
        return values
    if kind in {"integer", "number"}:
        return node.get("minimum", 0)
    if kind == "string":
        if node.get("pattern", "").startswith(("^RESERVE:", "^POOL:")):
            return node["pattern"].split(":", 1)[0][1:] + ":" + UUID
        return "a" * node.get("minLength", 1)
    return False if kind == "boolean" else None


def audit_event(action, event_type=None):
    if event_type is None:
        event_type = next(category for category, name, *_ in AUDIT_ROWS if name == action)
    common = DEFS["AuditEventV1"]["allOf"][0]["oneOf"][0]
    return {
        **{key: synthesize(common["properties"][key]) for key in common["required"] if key != "payload"},
        "eventType": event_type,
        "payload": synthesize(DEFS[f"Audit_{action}"]),
    }


def assert_strict(test, contract, good):
    engine = validator(contract)
    test.assertTrue(engine.is_valid(good), list(engine.iter_errors(good))[:1])
    test.assertFalse(engine.is_valid({**good, "unexpected": True}))
    required = next(iter(good))
    test.assertFalse(engine.is_valid({key: value for key, value in good.items() if key != required}))
    test.assertFalse(engine.is_valid([]))


class StructureTests(unittest.TestCase):
    def test_graph_and_source_inventories(self):
        assert_closed_contracts(schema())
        check_inventory()
        self.assertEqual(len(INDEXES), 19)
        self.assertEqual(set(INDEXES), set(RECORDS))
        self.assertEqual(len({action for _, action, *_ in AUDIT_ROWS}), 86)
        self.assertEqual(len({event_type for event_type, *_ in AUDIT_ROWS}), 24)
        self.assertEqual(len(ERROR_ROWS), 23)

    def test_rejects_bad_reference_or_open_object_in_formal_graph(self):
        for invalid in ({"$ref": "#/$defs/Missing"}, {"type": "object"}, {}, True):
            with self.subTest(invalid=invalid):
                document = deepcopy(schema())
                document["$defs"]["Invalid"] = invalid
                with self.assertRaises(ValueError):
                    assert_closed_contracts(document)

    def test_primitives_reject_coercion_non_numbers_leap_dates_and_utf8_paths(self):
        self.assertFalse(validator("M").is_valid("100"))
        self.assertFalse(validator("M").is_valid(True))
        self.assertFalse(validator("M").is_valid(2**53))
        self.assertFalse(validator("Nonzero").is_valid(0))
        self.assertTrue(validator("S").is_valid(-(2**53 - 1)))
        self.assertFalse(validator("H").is_valid("a" * 63 + "\n"))
        self.assertFalse(validator("Date").is_valid("2026-02-29"))
        self.assertTrue(validator("Date").is_valid("2024-02-29"))
        self.assertFalse(validator("UTC").is_valid("2026-02-29T04:05:06Z"))
        self.assertFalse(validator("FileName").is_valid("../sekrety"))

    def test_backup_schema_rejects_versions_algorithms_and_crossed_envelope(self):
        for variant in DEFS["HomeBackupV1"]["oneOf"]:
            fixture = synthesize(variant)
            assert_strict(self, "HomeBackupV1", fixture)
            self.assertFalse(validator("HomeBackupV1").is_valid({**fixture, "backupVersion": 2}))
        password = synthesize(DEFS["HomeBackupV1"]["oneOf"][1])
        for mutation in ({"checksum": H}, {"iterations": 1}, {"salt": "X" * 22 + "=="}, {"payload": "X" * 21 + "B=="}):
            self.assertFalse(validator("HomeBackupV1").is_valid({**password, **mutation}))

    def test_provenance_fields_are_disjoint(self):
        for branch in DEFS["FundingProvenance"]["oneOf"]:
            fixture = synthesize(branch)
            self.assertTrue(validator("FundingProvenance").is_valid(fixture))
            for another in DEFS["FundingProvenance"]["oneOf"]:
                if another is not branch:
                    altered = {**fixture, "kind": synthesize(another)["kind"]}
                    self.assertFalse(validator("FundingProvenance").is_valid(altered))

    def test_reconstructed_buyin_has_no_allocation_and_does_not_own_receipt(self):
        event = audit_event("BUY_IN_COMMITTED")
        reconstructed = synthesize(DEFS["Audit_BUY_IN_COMMITTED"]["oneOf"][1])
        event["payload"] = reconstructed
        self.assertTrue(validator("auditEvents").is_valid(event))
        self.assertFalse(validator("Audit_BUY_IN_COMMITTED").is_valid({**reconstructed, "allocationId": UUID}))
        event.update(receipt=synthesize(DEFS["StandardReceipt"]), requestKey="test-key", requestScope=f"G:{UUID}:{UUID}")
        self.assertIn("reconstructed_opening_receipt_belongs_to_cash_control", list(receipt_errors(event, {})))

    def test_removed_setting(self):
        engine = validator("Command_SETTING_CHANGE")
        self.assertFalse(engine.is_valid({"type": "SETTING_CHANGE", "key": "application.preferences",
                                         "value": {}, "expectedSettingRevision": 0}))
        self.assertFalse(engine.is_valid({"type": "SETTING_CHANGE", "key": "backup.reminders",
                                         "value": False, "expectedSettingRevision": 0}))
        self.assertTrue(engine.is_valid({"type": "SETTING_CHANGE", "key": "backup.reminders",
                                        "value": True, "expectedSettingRevision": 0}))

    def test_final_cash_payload_has_no_batch(self):
        stage = DEFS["Audit_CASH_MISMATCH_RESOLVED"]["oneOf"]
        self.assertFalse(validator("Audit_CASH_MISMATCH_RESOLVED").is_valid({**synthesize(stage[1]), "batchId": UUID}))
        self.assertFalse(validator("Audit_CASH_MISMATCH_RESOLVED").is_valid({**synthesize(stage[0]), "stage": "FINAL_RECONCILED"}))


def record_test(name):
    def case(self):
        fixture = audit_event("PLAYER_CREATED") if name == "auditEvents" else synthesize(RECORDS[name])
        assert_strict(self, name, fixture)
    return case


def command_test(command):
    def case(self):
        contract = f"Command_{command}"
        if command == "MIGRATION":
            # Use a reserved synthetic attempt to assert an empty catalog admits no command.
            self.assertFalse(validator(contract).is_valid({"type": command, "migrationKey": "unregistered-1-to-2"}))
            return
        good = synthesize(DEFS[contract])
        assert_strict(self, contract, good)
        self.assertFalse(validator(contract).is_valid({**good, "type": "UNKNOWN_COMMAND"}))
        for alternative in DEFS[contract].get("oneOf", []):
            assert_strict(self, contract, synthesize(alternative))
    return case


def audit_test(event_type, action):
    def case(self):
        contract = f"Audit_{action}"
        fixture = audit_event(action, event_type)
        assert_strict(self, contract, fixture["payload"])
        self.assertTrue(validator("auditEvents").is_valid(fixture))
        other = next(kind for kind, *_ in AUDIT_ROWS if kind != event_type)
        self.assertFalse(validator("auditEvents").is_valid({**fixture, "eventType": other}))
        for alternative in DEFS[contract].get("oneOf", []):
            assert_strict(self, contract, synthesize(alternative))
    return case


for name in RECORDS:
    setattr(StructureTests, f"test_record_{name}", record_test(name))
for command, *_ in COMMAND_ROWS:
    setattr(StructureTests, f"test_command_{command}", command_test(command))
for event_type, action, *_ in AUDIT_ROWS:
    setattr(StructureTests, f"test_audit_{action}", audit_test(event_type, action))
