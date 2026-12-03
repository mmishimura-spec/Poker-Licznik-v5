"""Reachability, branch partition, field-boundary and normative R1.1 probes."""

from copy import deepcopy
import unittest

from jsonschema import Draft202012Validator

import contracts
from audit import AUDIT_ROWS
from schemas import DEFS, FORMATS, RECORDS, schema, validator
from structure_r11 import index_evidence, reachable_names
from test_structure import PRIMITIVES, UUID, audit_event, synthesize

DEFINITIONS = {**DEFS, **RECORDS}
OTHER_UUID = "0682e420-53b8-4d38-a109-4f4a6c76ea99"


class EmptyCatalog(ValueError):
    """The currently approved catalog has no entries for this branch."""


def example(node):
    if node is False:
        raise EmptyCatalog
    if "$ref" in node:
        name = node["$ref"][8:]
        if name in {"AuditEventV1", "auditEvents"}:
            return audit_event("PLAYER_CREATED")
        if name == "CashCountLines":
            return [{"denominationCents": n, "quantity": 0} for n in DEFS["CashDenomination"]["enum"]]
        if name == "Ciphertext":
            return "A" * 24
        return synthesize(node) if name not in RECURSIVE_EXAMPLES else example(DEFINITIONS[name])
    if "oneOf" in node:
        for branch in node["oneOf"]:
            try:
                return example(branch)
            except EmptyCatalog:
                continue
        raise EmptyCatalog
    if node.get("type") == "object":
        result = {key: example(node["properties"][key]) for key in node["required"]}
        if "activeSlot" in node["properties"]:
            result["activeSlot"] = "ACTIVE"
        if "reversalOf" in result and "reversalKey" in node["properties"]:
            result["reversalOf"] = None
        return result
    if node.get("type") == "array":
        required = node.get("minItems", 0)
        if required and node["items"] == {"$ref": "#/$defs/CashCountLine"}:
            return [{"denominationCents": n, "quantity": 0} for n in DEFS["CashDenomination"]["enum"]]
        values = [example(node["items"]) for _ in range(required)]
        if len(values) > 1 and node["items"] in ({"$ref": "#/$defs/PlayerTarget"}, {"$ref": "#/$defs/OperationalParticipant"}):
            values[1]["playerId"] = OTHER_UUID
        if values and node["items"] == {"$ref": "#/$defs/PlannedLine"}:
            values[1].update(entryId=OTHER_UUID, lineNumber=1, signedAmountCents=-1)
        return values
    return synthesize(node)


RECURSIVE_EXAMPLES = {name for name, node in DEFINITIONS.items()
                      if node is False or "$ref" in node or "oneOf" in node or node.get("type") in {"object", "array"}}
EMPTY_ROOTS = {"MigrationKey", "MigrationDescriptorV1", "MigrationValidationResultV1"}


def component(node):
    return Draft202012Validator({**schema(), "allOf": [node]}, format_checker=FORMATS)


def contract_test(name):
    def run(self):
        node = DEFINITIONS[name]
        engine = validator(name)
        try:
            if name in {"AuditEventV1", "auditEvents"}:
                specimen = audit_event("PLAYER_CREATED")
            elif name in PRIMITIVES:
                specimen = PRIMITIVES[name]
            else:
                specimen = example(node)
        except EmptyCatalog:
            self.assertIn(name, EMPTY_ROOTS)
            self.assertFalse(engine.is_valid({"migrationKey": "unregistered-1-to-2"}))
            return
        self.assertTrue(engine.is_valid(specimen), next(engine.iter_errors(specimen), None))
        alternatives = node.get("oneOf", [])
        for i, branch in enumerate(alternatives):
            with self.subTest(alternative=i):
                try:
                    candidate = example(branch)
                except EmptyCatalog:
                    self.assertEqual(name, "migrationHistory")
                    continue
                self.assertTrue(engine.is_valid(candidate), next(engine.iter_errors(candidate), None))
                self.assertEqual([j for j, shape in enumerate(alternatives) if component(shape).is_valid(candidate)], [i])
        if isinstance(specimen, dict):
            self.assertFalse(engine.is_valid({**specimen, "_unknownR11": "no"}))
            required_fields = list(specimen)
            for key in required_fields:
                with self.subTest(missing=key):
                    without = dict(specimen)
                    del without[key]
                    self.assertFalse(engine.is_valid(without))
        elif isinstance(specimen, list):
            self.assertFalse(engine.is_valid({"array": specimen}))
        elif isinstance(specimen, str):
            self.assertFalse(engine.is_valid([specimen]))
        elif type(specimen) in {int, float}:
            self.assertFalse(engine.is_valid(str(specimen)))
        elif type(specimen) is bool:
            self.assertFalse(engine.is_valid(1))
        else:
            self.assertFalse(engine.is_valid(0))
        if node.get("type") in {"integer", "number"}:
            for word, adjustment in (("minimum", -1), ("maximum", 1)):
                if word in node:
                    limit = node[word]
                    self.assertTrue(engine.is_valid(limit))
                    self.assertFalse(engine.is_valid(limit + adjustment))
    return run


class R11StructureTests(unittest.TestCase):
    def test_primary_and_index_columns_exist_in_respective_shapes(self):
        reports = index_evidence()
        self.assertEqual(len(reports), 19)
        self.assertEqual(reports["gameDrafts"]["primaryKey"], "gameId")
        self.assertIn({"fields": ["gameId", "position"], "unique": True, "sparse": False}, reports["gameParticipants"]["indexes"])
        self.assertIn({"fields": ["transitionIndexId", "transitionIndexStage"], "unique": True, "sparse": True},
                      reports["auditEvents"]["indexes"])

    def test_observation_storage_and_input_select_disjoint_shapes(self):
        public = example(DEFS["PhysicalObservationInput"])
        self.assertTrue(validator("PhysicalObservationInput").is_valid(public))
        self.assertFalse(validator("PhysicalObservation").is_valid(public))
        stored = {**public, "dataGenerationId": UUID, "technicalRevision": 0}
        self.assertTrue(validator("PhysicalObservation").is_valid(stored))
        self.assertFalse(validator("PhysicalObservationInput").is_valid(stored))

    def test_money_and_provenance_fields_have_coupled_structure(self):
        closing = example(DEFS["FundingClosure"])
        keep = {**closing, "action": "KEEP"}
        self.assertTrue(validator("FundingClosure").is_valid(keep))
        self.assertFalse(validator("FundingClosure").is_valid({**keep, "refundedCashCents": 1}))
        event = example(DEFS["FundingEvent"])
        self.assertTrue(validator("FundingEvent").is_valid(event))
        self.assertFalse(validator("FundingEvent").is_valid({**event, "confirmedAt": None}))
        recorded = {**event, "confirmedAt": None, "operationIntentId": None,
                    "provenance": {"kind": "RECONSTRUCTED", "controlId": UUID, "batchId": UUID}}
        self.assertFalse(validator("FundingEvent").is_valid(recorded))
        self.assertFalse(validator("FundingEvent").is_valid({**recorded, "operationIntentId": UUID}))

    def test_active_slot_is_required_for_pending_intent_and_absent_when_terminal(self):
        active = example(RECORDS["operationIntents"])
        engine = validator("operationIntents")
        self.assertTrue(engine.is_valid(active))
        active.pop("activeSlot")
        self.assertFalse(engine.is_valid(active))
        active["status"] = "COMMITTED"
        self.assertTrue(engine.is_valid(active))
        self.assertFalse(engine.is_valid({**active, "activeSlot": "ACTIVE"}))

    def test_only_reversals_have_a_sparse_reversal_index_key(self):
        for name in ("ledgerTransactions", "chipMovements"):
            record = example(RECORDS[name])
            engine = validator(name)
            self.assertTrue(engine.is_valid(record))
            self.assertFalse(engine.is_valid({**record, "reversalKey": "wrong"}))
            undo = {**record, "type": "REVERSAL", "reversalOf": OTHER_UUID, "reversalKey": "inverse"}
            self.assertTrue(engine.is_valid(undo))
            self.assertFalse(engine.is_valid({**undo, "reversalKey": None}))

    def test_historical_snapshot_cannot_contain_operational_references(self):
        historical = example(DEFS["GameSnapshotV1"]["oneOf"][1])
        engine = validator("GameSnapshotV1")
        self.assertTrue(engine.is_valid(historical))
        for key in ("ledgerTransactionIds", "chipMovementIds"):
            self.assertFalse(engine.is_valid({**historical, key: [UUID]}))
        self.assertFalse(engine.is_valid({**historical, "fundingEvents": []}))

    def test_operational_snapshot_requires_two_to_twelve_players(self):
        operational = example(DEFS["GameSnapshotV1"]["oneOf"][0])
        engine = validator("GameSnapshotV1")
        self.assertTrue(engine.is_valid(operational))
        self.assertFalse(engine.is_valid({**operational, "participants": operational["participants"][:1]}))
        import uuid
        rows = [{**operational["participants"][0], "playerId": str(uuid.UUID(int=i, version=4))}
                for i in range(13)]
        self.assertTrue(engine.is_valid({**operational, "participants": rows[:12]}))
        self.assertFalse(engine.is_valid({**operational, "participants": rows}))

    def test_transition_envelope_cannot_mix_scope_fields_between_stages(self):
        event = audit_event("RESTORE_COMPLETED")
        event.update(receipt=example(DEFS["MainTransitionReceipt"]), transitionIndexId=UUID, transitionIndexStage="MAIN_COMMITTED",
                     requestScope="G:source", requestKey="test")
        engine = validator("auditEvents")
        self.assertTrue(engine.is_valid(event))
        self.assertFalse(engine.is_valid({**event, "receipt": example(DEFS["FinalTransitionReceipt"])}))
        final = deepcopy(event)
        del final["requestScope"]
        del final["requestKey"]
        final.update(receipt=example(DEFS["FinalTransitionReceipt"]), transitionIndexStage="FINAL")
        self.assertTrue(engine.is_valid(final))


for name in reachable_names():
    setattr(R11StructureTests, f"test_contract_{name}", contract_test(name))


class R11LogicalKeysTests(unittest.TestCase):
    def test_logical_references_resolve_and_reject_wrong_typed_target(self):
        from record_links import nested_link_errors

        data = {table: [] for table in RECORDS}
        data["cashReconciliations"] = [{"resolutionEvidence": [{"assignments": [{"entryId": UUID}]}]}]
        data["migrationHistory"] = [{"historicalGameId": OTHER_UUID}]
        indexes = {table: {} for table in RECORDS}
        indexes["players"][UUID] = {}
        self.assertEqual(set(nested_link_errors(data, indexes)), {
            ("DBI-12", "cashReconciliations", "resolutionEvidence.*.assignments.*.entryId"),
            ("DBI-12", "migrationHistory", "historicalGameId"),
        })
        indexes["ledgerEntries"][UUID] = {}
        indexes["games"][OTHER_UUID] = {}
        self.assertEqual(list(nested_link_errors(data, indexes)), [])
        data["cashReconciliations"][0]["resolutionEvidence"][0]["assignments"][0]["entryId"] = None
        self.assertEqual(list(nested_link_errors(data, indexes)), [])

    def test_differing_object_contents_do_not_make_duplicate_ids_unique(self):
        from record_links import nested_link_errors

        data = {table: [] for table in RECORDS}
        indexes = {table: {} for table in RECORDS}
        first = {"fundingId": UUID, "refundedCashCents": 0}
        second = {"fundingId": OTHER_UUID, "refundedCashCents": 100}
        data["auditEvents"] = [{"payload": {"fundingClosures": [first, second]}}]
        self.assertEqual(list(nested_link_errors(data, indexes)), [])
        second["fundingId"] = UUID
        self.assertEqual(list(nested_link_errors(data, indexes)), [("NC-I08", "auditEvents", "payload.fundingClosures")])


def index_test(table):
    def run(self):
        from domain import INDEXES, index_errors

        key, columns = INDEXES[table]
        self.assertEqual(list(index_errors(table, [{key: UUID}, {key: OTHER_UUID}])), [])
        self.assertIn(("V3", "duplicate_primary", table, key), list(index_errors(table, [{key: UUID}, {key: UUID}])))
        for fields in columns:
            with self.subTest(fields=fields):
                values = dict.fromkeys(fields, "same")
                first, second = {**values, key: UUID}, {**values, key: OTHER_UUID}
                self.assertIn(("V3", "duplicate_index", table, fields), list(index_errors(table, [first, second])))
                second[fields[-1]] = "distinct"
                self.assertEqual(list(index_errors(table, [first, second])), [])
                second[fields[-1]] = None
                self.assertEqual(list(index_errors(table, [first, second])), [])
    return run


for name in RECORDS:
    setattr(R11LogicalKeysTests, f"test_index_{name}", index_test(name))


def branch_for(path, terminal):
    if not path:
        return terminal
    if path[0] == "*":
        return [branch_for(path[1:], terminal)]
    return {path[0]: branch_for(path[1:], terminal)}


class R11NestedIndexTests(unittest.TestCase):
    def test_all_declared_nested_reference_paths_check_the_corresponding_table(self):
        from record_links import LINKS, nested_reference_errors

        for table, relations in LINKS.items():
            for path, target in relations.items():
                with self.subTest(table=table, path=path, target=target):
                    data = {name: [] for name in RECORDS}
                    data[table] = [branch_for(path, UUID)]
                    indexes = {name: {} for name in RECORDS}
                    self.assertIn(("DBI-12", table, ".".join(path)), list(nested_reference_errors(data, indexes)))
                    indexes[target][UUID] = {}
                    self.assertEqual(list(nested_reference_errors(data, indexes)), [])

    def test_all_declared_nested_unique_keys_ignore_non_key_data(self):
        from record_links import KEYED_COLLECTIONS, nested_uniqueness_errors

        for table, collection in KEYED_COLLECTIONS.items():
            for path, columns in collection.items():
                with self.subTest(table=table, path=path, columns=columns):
                    data = {name: [] for name in RECORDS}
                    first = dict.fromkeys(columns, UUID)
                    second = {**first, "extraData": "different"}
                    row = branch_for(path, [first, second])
                    if path == ("snapshot", "participants", "*", "finalChips"):
                        row["snapshot"]["participants"][0]["playerId"] = UUID
                    if path == ("payload", "planData", "transactions", "*", "entries"):
                        row["payload"]["planData"]["transactions"][0]["transactionId"] = UUID
                    data[table] = [row]
                    self.assertIn(("NC-I08", table, ".".join(path)), list(nested_uniqueness_errors(data)))
                    second[columns[-1]] = OTHER_UUID
                    self.assertEqual(list(nested_uniqueness_errors(data)), [])
