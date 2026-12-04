"""Common import protocol tests using real files and separate model transactions."""

from copy import deepcopy
from dataclasses import replace
from pathlib import Path
import sqlite3
from tempfile import TemporaryDirectory
from threading import Thread
import unittest

import contracts
from backup_evidence import read_import_source
from capacity import CapacityResult, compact, measure, none_envelope, parse_strict
from capacity_evidence import StorageCut, measured_preflight
from import_coordinator import (Coordinator, Cut, Gate, ImportQuote, Proposal, STAGES, activation_barrier, model_command_hash,
                                ordinary_finance_allowed, project, remaining_stages)
from schemas import DEFS, RECORDS, validator
from test_arch_simplify_04b import add_verified, record
from test_domain import minimal_database
from test_funding import ident
from test_r12_integrity import request
from test_r14_history import restore_images
from test_r14d_durable_contracts import documented_exchange, transfer_images
from test_r14c_lifecycle import audited
from test_structure import synthesize
from versions import SUPPORTED_SCHEMA_VERSIONS as VERSIONS


def pack(image):
    return compact(none_envelope(compact(image))).encode()


def write(path, raw):
    path.write_bytes(raw)
    return path


class SQLiteStores:
    """Persist existing model tables and the existing LOCAL record independently."""

    def __init__(self, path, seed=None):
        self.main_path = path / "main.sqlite"
        self.local_path = path / "local.sqlite"
        if seed is not None:
            with sqlite3.connect(self.main_path) as db:
                for name in RECORDS:
                    db.execute(f'CREATE TABLE "{name}" (position INTEGER PRIMARY KEY, raw BLOB NOT NULL)')
                self.write_main(db, seed.main)
            with sqlite3.connect(self.local_path) as db:
                db.execute("CREATE TABLE authority (id INTEGER PRIMARY KEY, raw BLOB NOT NULL)")
                db.execute("INSERT INTO authority VALUES(1, ?)", (compact(seed.local).encode(),))

    @staticmethod
    def read_main(db):
        return {name: [parse_strict(raw) for raw, in db.execute(f'SELECT raw FROM "{name}" ORDER BY position')]
                for name in RECORDS}

    @staticmethod
    def write_main(db, main, previous=None):
        for name, rows in main.items():
            if previous is not None and previous[name] == rows:
                continue
            db.execute(f'DELETE FROM "{name}"')
            db.executemany(f'INSERT INTO "{name}"(raw) VALUES(?)', [(compact(row).encode(),) for row in rows])

    @staticmethod
    def read_local(db):
        return parse_strict(db.execute("SELECT raw FROM authority WHERE id=1").fetchone()[0])

    def read(self):
        with sqlite3.connect(self.main_path) as main, sqlite3.connect(self.local_path) as local:
            main.execute("BEGIN")
            return Cut(self.read_main(main), self.read_local(local))

    def compare_and_commit(self, before, after):
        main_changed = before.main != after.main
        local_changed = before.local != after.local
        if main_changed == local_changed:
            raise AssertionError("each step commits exactly one store")
        if main_changed:
            with sqlite3.connect(self.main_path) as db:
                db.execute("BEGIN IMMEDIATE")
                if self.read_main(db) != before.main:
                    raise ValueError("store_cas")
                self.write_main(db, after.main, before.main)
        else:
            with sqlite3.connect(self.local_path) as db:
                db.execute("BEGIN IMMEDIATE")
                if self.read_local(db) != before.local:
                    raise ValueError("store_cas")
                db.execute("UPDATE authority SET raw=? WHERE id=1", (compact(after.local).encode(),))

    def bytes(self):
        return self.main_path.read_bytes(), self.local_path.read_bytes()


def proposal_files(directory, mode="STANDARD", *, empty=False):
    previous, local = minimal_database()
    # Make the archived financial image differ from MAIN before import.
    incoming, _ = deepcopy((previous, local))
    for line in incoming["ledgerEntries"]:
        line["signedAmountCents"] *= 2
    incoming["players"][0].update(displayName='Łucja "test"', normalizedName='łucja "test"')
    source, envelope, target, fixture_local, transition = restore_images(incoming, local)
    if mode == "TRANSFER":
        envelope, target, fixture_local, transition = transfer_images()
        source = parse_strict(envelope["payload"].encode())
        empty = True
    root = target["metadata"][0]
    root["activatedAt"] = None
    binding = root["transition"]["binding"]
    event = target["auditEvents"][-1]
    if empty:
        before = deepcopy(binding["from"])
        before.update(authorityStatus="UNASSIGNED", databaseId=None, dataGenerationId=None,
                      authorityEpoch=0, transferId=None, recoveryAuthorityBinding=None)
        local.update(context=before)
        if mode == "TRANSFER":
            local = deepcopy(fixture_local)
            local["transition"] = None
        binding.update({"from": before, "protectedBranch": None, "acceptedLocalRevision": local["revision"]})
        previous = {name: [] for name in RECORDS}
        event.update(requestScope=f"B:{before['installationId']}")
        event["receipt"].update(requestGenerationId=None, requestInstallationId=before["installationId"])
        event["payload"]["previousGenerationId"] = event["payload"]["previousBranchBackupId"] = None
    protected = None
    if not empty:
        prior, *_ = restore_images(previous, local)
        prior.update(backupId=ident(15000), backupType="LOCAL")
        raw = pack(prior)
        history = record(prior, raw)
        add_verified(previous, history)
        protected = write(directory / "protected.none", raw)
        binding["protectedBranch"] = {key: history[key] for key in DEFS["ProtectedBranch"]["properties"] if key != "backupId"}
        binding["protectedBranch"]["backupId"] = prior["backupId"]
        event["payload"]["previousBranchBackupId"] = prior["backupId"]

    fields = {"backupId": source["backupId"], "checksum": envelope["checksum"], "reason": "Próba formalna"}
    if mode == "EMERGENCY":
        transfer_id = ident(15001)
        origin = source["data"]["metadata"][0]
        recovery = {"reason": "EMERGENCY", "transferId": transfer_id, "backupId": source["backupId"],
                    "checksum": envelope["checksum"], "newGenerationId": root["dataGenerationId"]}
        root.update(recoveryAuthorityBinding=recovery, transferId=transfer_id)
        binding["kind"] = "EMERGENCY"
        binding["to"].update(recoveryAuthorityBinding=recovery, transferId=transfer_id)
        fields.update(sourceUnavailableConfirmed=True, noOtherActiveTargetConfirmed=True)
        event.update(eventType="DEVICE_TRANSFER_CHANGED", payload={
            **fields, "action": "EMERGENCY_TAKEOVER", "transitionId": transition, "transitionStage": "MAIN_COMMITTED",
            "transferId": transfer_id, "sourceBackupId": fields["backupId"], "newGenerationId": root["dataGenerationId"],
            "targetEpoch": root["authorityEpoch"],
        })
        del event["payload"]["backupId"]
        target["deviceTransfers"] = [{
            **synthesize(RECORDS["deviceTransfers"]), "id": transfer_id, "databaseId": origin["databaseId"],
            "sourceInstallationId": origin["installationId"], "targetInstallationId": root["installationId"],
            "sourceEpoch": origin["authorityEpoch"], "targetEpoch": root["authorityEpoch"],
            "backupId": source["backupId"], "checksum": envelope["checksum"], "transferType": "EMERGENCY",
            "status": "RECOVERY_PENDING", "sourceBusinessRevision": source["businessRevision"],
            "sourceRecoveryRevision": source["recoveryRevision"], "sourceDataGenerationId": origin["dataGenerationId"],
            "sourceRetiredAt": None, "activatedAt": None, "completedAt": None,
            "cashReconciliationId": None, "chipInventoryId": None,
        }]
        payload = {"type": "EMERGENCY_TAKEOVER", **fields}
    else:
        payload = {"type": "RESTORE", "mode": mode, **fields}
        if mode == "TRANSFER":
            payload.update(transferId=source["data"]["metadata"][0]["transferId"], sourceRetiredConfirmed=True)
    if empty:
        cmd = {**synthesize(DEFS["CommandEnvelopeV1"]["oneOf"][1]), "payload": payload, "expectedLocalRevision": local["revision"]}
        cmd["authority"] = {key: local["context"][key] for key in DEFS["BootstrapCommandAuthority"]["properties"]}
    else:
        cmd = request(previous, payload)
    cmd.update(commandId=binding["commandId"], idempotencyKey=binding["commandKey"])
    cmd["commandHash"] = binding["commandHash"] = event["receipt"]["commandHash"] = model_command_hash(cmd)
    original = write(directory / "incoming.none", compact(envelope).encode())
    return Cut(previous, local), Proposal(cmd, binding, target, original, protected, ident(15002), ident(15003))


def extent(cut, template):
    """Measure a 19-table state as a sizing projection, even while import blocks backup."""
    if cut.root is None:
        return None
    root = cut.root
    fields = ("appVersion", "databaseId", "dataGenerationId", "schemaVersion", "environment",
              "businessRevision", "recoveryRevision")
    projected = {key: value for key, value in root.items() if key not in {"lease", "writerFencingToken"}}
    return {**template, **{key: root[key] for key in fields}, "sourceInstallationId": root["installationId"],
            "data": {**cut.main, "metadata": [projected]}}


def import_budget(initial, proposal, *, labels=STAGES, quota=2**24, current=None, copies=(), candidate=0, reserve=8192):
    cut = initial
    known, metrics = {}, {}
    previous_exists = initial.root is not None
    source_path = proposal.source_path
    source, _ = read_import_source(source_path.read_bytes(), proposal.mode, VERSIONS, initial.local["context"]["environment"])
    source_bytes = source_path.stat().st_size
    old_bytes = len(compact(initial.main).encode()) if previous_exists else 0
    protected_file = proposal.protected_path.stat().st_size if proposal.protected_path else 0
    for stage in labels:
        last, cut = cut, project(cut, proposal, stage, VERSIONS)[0]
        image = extent(cut, source)
        if image is None:
            continue
        local_size = len(compact(cut.local).encode())
        root_size = len(compact(cut.root).encode())
        main_size = len(compact(cut.main).encode())
        previous_and_new = len(compact(last.main).encode()) if stage == "main_committed" and last.root else 0
        # Conservatively keep staging and recovery reservation through FINAL.
        storage = StorageCut(main_size + previous_and_new, source_bytes, 0,
                             local_size + protected_file, copies, candidate, reserve)
        known[stage] = (image, storage)
        measurements = measure(image)
        by_table = {table: [len(compact(row).encode()) for row in rows] for table, rows in image["data"].items()}
        metrics[stage] = {
            "recordBytesByTable": {table: {"max": max(sizes, default=0), "total": sum(sizes)}
                                   for table, sizes in by_table.items()},
            "maxRecordBytes": measurements.record_bytes, "payloadBytes": measurements.payload_bytes,
            "noneBytes": measurements.none_bytes, "records": measurements.count, "depth": measurements.depth,
            "rootBytes": root_size, "localBytes": local_size, "previousBeforeImportBytes": old_bytes,
            "previousCoexistingBytes": previous_and_new, "mainBytes": main_size,
            "stagingBytes": source_bytes, "recoveryReserveBytes": reserve, "protectedFileBytes": protected_file,
            "retainedLocalFilesBytes": list(copies), "candidateFileBytes": candidate, "peakCutBytes": storage.bytes_required(),
        }
    version = initial.stamp()[0]
    expected = set(remaining_stages(initial, proposal))
    if initial.root is None:
        # A pre-MAIN bootstrap has no ROOT to serialize. Its LOCAL-only
        # storage is a separate allocation and full bootstrap bounds stay partial.
        expected.discard("local_prepared")
    verdict = measured_preflight(version, current or version, expected, known, quota)
    return ImportQuote(initial.stamp(), proposal.capacity_identity(), verdict), metrics


class ImportTests(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.directory = Path(temp.name)
        self.initial, self.proposal = proposal_files(self.directory)
        self.store = SQLiteStores(self.directory, self.initial)
        self.gate = Gate()
        self.coordinator = Coordinator(self.store, self.gate, VERSIONS)

    def cut(self):
        return self.store.read()

    def advance(self, stage, *, token=None, proposal=None, quote=None, expected=None):
        active = self.cut()
        binding = proposal or self.proposal
        # Isolated protocol probes use an admitted capacity dependency.
        # The dedicated preflight probes pass a quote from measured_preflight.
        supply = ImportQuote(active.stamp(), binding.capacity_identity(), CapacityResult("PASS", ()))
        recorded = expected or active.stamp()
        if token is not None:
            return self.coordinator.advance(binding, stage, token=token, expected=recorded, quote=quote or supply)
        with self.gate.hold() as auth:
            return self.coordinator.advance(binding, stage, token=auth, expected=recorded, quote=quote or supply)

    def deny(self, label, pattern, **opts):
        preserved = self.store.bytes()
        with self.assertRaisesRegex((ValueError, OSError), pattern):
            self.advance(label, **opts)
        self.assertEqual(self.store.bytes(), preserved)

    def test_existing_branch_five_durable_cuts_and_two_receipts(self):
        prior_raw = self.proposal.protected_path.read_bytes()
        source = read_import_source(self.proposal.source_path.read_bytes(), "STANDARD", VERSIONS, "TEST")[0]
        end_revisions = [(1, 2, 3, 1), (1, 2, 3, 2), (1, 2, 2, 2), (1, 2, 2, 3), (1, 3, 3, 3)]
        self.assertTrue(ordinary_finance_allowed(self.initial))
        for stage, expected in zip(STAGES, end_revisions, strict=True):
            with self.subTest(stage=stage):
                self.advance(stage)
                # Reopen both connections from durable data at every boundary.
                self.store = self.coordinator.store = SQLiteStores(self.directory)
                cut = self.cut()
                self.assertEqual((cut.root["businessRevision"], cut.root["recoveryRevision"],
                                  cut.root["technicalRevision"], cut.local["revision"]), expected)
                self.assertFalse(ordinary_finance_allowed(cut))
                if stage in STAGES[:2]:
                    domain_tables = set(RECORDS) - {"metadata", "auditEvents"}
                    self.assertEqual({k: cut.main[k] for k in domain_tables}, {k: self.initial.main[k] for k in domain_tables})
                    self.assertEqual(cut.main["auditEvents"][:-1], self.initial.main["auditEvents"])
                    self.assertEqual(cut.main["auditEvents"][-1]["payload"]["action"], "RESTORE_STARTED")
                    self.assertIsNone(cut.main["auditEvents"][-1]["receipt"])
                else:
                    if stage in {"main_committed", "local_committed"}:
                        before = self.store.bytes()
                        self.assertEqual(self.advance("read_main")["transitionStage"], "MAIN_COMMITTED")
                        self.assertEqual(self.store.bytes(), before)
                    self.assertEqual(cut.main["ledgerEntries"], source["data"]["ledgerEntries"])
                    self.assertEqual(cut.root["authorityStatus"], "RECOVERY_PENDING")
                    self.assertTrue(cut.root["safetyGates"]["cashCheckRequired"])
                    self.assertTrue(cut.root["safetyGates"]["chipInventoryRequired"])
                self.assertEqual(self.proposal.protected_path.read_bytes(), prior_raw)
        before = self.store.bytes()
        receipt = self.advance("read_final")
        self.assertEqual(receipt["transitionStage"], "FINAL")
        events = [row for row in self.cut().main["auditEvents"] if row.get("transitionIndexId") == receipt["transitionId"]]
        self.assertEqual(len(events), 2)
        self.assertEqual(receipt["mainEventId"], events[0]["id"])
        self.assertEqual(self.store.bytes(), before)
        self.deny("main_committed", "invalid_transition_order")

    def test_mode_entry_authorization_and_shared_commit(self):
        for mode in ("STANDARD", "TRANSFER", "EMERGENCY"):
            with self.subTest(mode=mode), TemporaryDirectory() as temp:
                path = Path(temp)
                initial, proposal = proposal_files(path, mode)
                self.store = SQLiteStores(path, initial)
                self.coordinator = Coordinator(self.store, self.gate, VERSIONS)
                steps = STAGES if initial.root else STAGES[1:]
                missing = {"TRANSFER": "sourceRetiredConfirmed", "EMERGENCY": "sourceUnavailableConfirmed"}.get(mode)
                if missing:
                    invalid = deepcopy(proposal.command)
                    invalid["payload"][missing] = False
                    self.deny(steps[0], "invalid_import_command", proposal=replace(proposal, command=invalid))
                if mode == "EMERGENCY":
                    invalid = deepcopy(proposal.command)
                    invalid["payload"]["noOtherActiveTargetConfirmed"] = False
                    self.deny(steps[0], "invalid_import_command", proposal=replace(proposal, command=invalid))
                for stage in steps:
                    self.advance(stage, proposal=proposal)
                receipt = self.advance("read_final", proposal=proposal)
                self.assertEqual(receipt["requestGenerationId"], initial.local["context"]["dataGenerationId"])
                self.assertEqual(self.cut().root["authorityStatus"], "RECOVERY_PENDING")
                self.assertFalse(ordinary_finance_allowed(self.cut()))

    def test_none_diagnostic_modes_and_invalid_images_do_not_touch_either_store(self):
        data, _, local = documented_exchange()
        pending, *_ = restore_images(data, local)
        clean, _ = read_import_source(self.proposal.source_path.read_bytes(), "STANDARD", VERSIONS, "TEST")
        for raw, issue in (
            (pack(pending), "unstable_backup"),
            (pack({**clean, "backupType": "TRANSFER"}), "unstable_backup"),
            (pack({**clean, "schemaVersion": 99}), "unknown_schema"),
            (b'{"format":"POKER_LICZNIK_DIAGNOSTIC","diagnosticVersion":1,"environment":"TEST","createdAt":"2026-12-03T00:00:00Z","issues":[]}',
             "VALIDATION_FAILED"),
            (b'{"format":"POKER_LICZNIK_HOME_BACKUP","format":"duplicate"}', "DUPLICATE_KEY"),
        ):
            with self.subTest(issue=issue):
                self.deny("root_prepared", issue, proposal=replace(self.proposal, source_path=write(self.directory/"bad", raw)))
        transfer, *_ = transfer_images()
        cross_mode = write(self.directory/"wrong-mode", compact(transfer).encode())
        self.deny("root_prepared", "VALIDATION_FAILED", proposal=replace(self.proposal, source_path=cross_mode))
        for section, mutate, reason in (
            ("V2", lambda image: image.update(businessRevision=0), "snapshot_root"),
            ("V3", lambda image: image["data"]["ledgerEntries"][0].update(transactionId=ident(15500)), "DBI-12"),
            ("V4", lambda image: image["data"]["ledgerEntries"][0].update(signedAmountCents=4), "DBI-05"),
            ("V6", lambda image: image["data"]["metadata"][0]["safetyGates"].update(cashCheckRequired=True), "unstable_backup_controls"),
        ):
            with self.subTest(level=section):
                altered = deepcopy(clean)
                mutate(altered)
                self.deny("root_prepared", reason,
                          proposal=replace(self.proposal, source_path=write(self.directory/"bad", pack(altered))))

    def test_missing_protection_and_broken_staging_leave_valid_branch(self):
        self.deny("root_prepared", "previous_branch_proof_required", proposal=replace(self.proposal, protected_path=None))
        self.advance("root_prepared")
        self.advance("local_prepared")
        raw = self.proposal.protected_path.read_bytes()
        self.proposal.protected_path.unlink()
        self.deny("main_committed", "No such file")
        self.proposal.protected_path.write_bytes(raw)
        raw = self.proposal.source_path.read_bytes()
        self.proposal.source_path.write_bytes(raw[:-3])
        self.deny("main_committed", "JSON|Unterminated")
        self.proposal.source_path.write_bytes(raw)
        self.advance("main_committed")
        self.assertNotEqual(self.cut().main["ledgerEntries"], self.initial.main["ledgerEntries"])

    def test_full_main_image_rejects_mangled_records_and_old_authority(self):
        self.advance("root_prepared")
        self.advance("local_prepared")
        for name, value in (("displayName", "Inne"), ("normalizedName", "inna")):
            with self.subTest(name=name):
                changed = deepcopy(self.proposal.main_image)
                changed["players"][0][name] = value
                self.deny("main_committed", "import_table_changed|normaliz", proposal=replace(self.proposal, main_image=changed))
        expected = self.cut().stamp()
        self.advance("main_committed")
        self.deny("local_committed", "stale_cas", expected=expected)
        self.deny("root_prepared", "invalid_transition_order")

    def test_web_lock_conflict_and_no_fallback(self):
        self.deny("root_prepared", "web_lock_required", token=object())
        self.gate.available = False
        self.deny("root_prepared", "web_lock_required")
        self.gate.available = True
        failures = []

        def competitor():
            try:
                self.advance("root_prepared")
            except ValueError as exc:
                failures.append(str(exc))

        with self.gate.hold() as token:
            worker = Thread(target=competitor)
            worker.start()
            worker.join()
            self.assertEqual(failures, ["web_lock_required"])
            self.advance("root_prepared", token=token)
        self.deny("local_prepared", "web_lock_required", token=token)
        different = deepcopy(self.proposal.binding)
        different["transitionId"] = ident(15501)
        self.deny("local_prepared", "conflicting_transition", proposal=replace(self.proposal, binding=different))

    def test_stale_cas_epoch_generation_revisions_fence_and_local_revision(self):
        base = self.cut().stamp()
        version, epoch, fence, local, installation = base
        for kwargs in ({"business": version.business + 1}, {"recovery": version.recovery + 1},
                       {"technical": version.technical + 1}, {"generation": ident(15502)}):
            self.deny("root_prepared", "stale_cas", expected=(replace(version, **kwargs), *base[1:]))
        self.deny("root_prepared", "stale_cas", expected=(version, epoch+1, fence, local, installation))
        self.deny("root_prepared", "stale_cas", expected=(version, epoch, fence+1, local, installation))
        self.deny("root_prepared", "stale_cas", expected=(version, epoch, fence, local+1, installation))
        for name, value in (("authorityEpoch", epoch+1), ("dataGenerationId", ident(15503)), ("fencingToken", fence+1)):
            cmd = deepcopy(self.proposal.command)
            cmd["authority"][name] = value
            cmd["commandHash"] = model_command_hash(cmd)
            binding = {**self.proposal.binding, "commandHash": cmd["commandHash"]}
            self.deny("root_prepared", "authority_context|NC-I19|authority_fence",
                      proposal=replace(self.proposal, command=cmd, binding=binding))

    def test_invalid_cut_order_and_receipt_replay_with_changed_hash(self):
        for stage in STAGES[1:]:
            self.deny(stage, "invalid_transition_order")
        self.advance("root_prepared")
        self.deny("main_committed", "invalid_transition_order")
        self.advance("local_prepared")
        self.advance("main_committed")
        self.deny("final", "invalid_transition_order")
        self.advance("local_committed")
        self.advance("final")
        altered = deepcopy(self.proposal.binding)
        altered["commandHash"] = "f"*64
        self.deny("read_final", "transition_receipt_conflict", proposal=replace(self.proposal, binding=altered))
        self.assertEqual(self.advance("read_final")["transitionStage"], "FINAL")

    def test_preflight_actual_images_quota_and_stale_bound(self):
        quote, observed = import_budget(self.initial, self.proposal)
        self.assertEqual(set(observed), set(STAGES))
        threshold = max(row["peakCutBytes"] for row in observed.values())
        self.assertLess(threshold, sum(row["peakCutBytes"] for row in observed.values()))
        missing, _ = import_budget(self.initial, self.proposal, labels=STAGES[:-1])
        self.assertEqual(missing.result.status, "RESTRICTED")
        self.deny("root_prepared", "capacity_not_admitted", quote=missing)
        different = replace(self.proposal, final_event_id=ident(15607))
        self.deny("root_prepared", "capacity_not_admitted", proposal=different, quote=quote)
        for quota, status in ((None, "RESTRICTED"), (threshold-1, "BLOCKED"), (threshold, "PASS"), (threshold+1, "PASS")):
            with self.subTest(quota=quota):
                bound, metrics = import_budget(self.initial, self.proposal, quota=quota)
                self.assertEqual(metrics, observed)
                self.assertEqual(bound.result.status, status)
                if status != "PASS":
                    self.deny("root_prepared", "capacity_not_admitted", quote=bound)
        self.advance("root_prepared", quote=quote)
        self.deny("local_prepared", "capacity_not_admitted", quote=quote)
        position = self.cut()
        verified, _ = import_budget(position, self.proposal, labels=STAGES[1:])
        self.advance("local_prepared", quote=verified)
        position = self.cut()
        changed, _ = import_budget(position, self.proposal, labels=STAGES[2:],
                                   current=replace(position.stamp()[0], technical=999))
        self.assertEqual(changed.result.status, "RESTRICTED")
        self.deny("main_committed", "capacity_not_admitted", quote=changed)
        measured, _ = import_budget(position, self.proposal, labels=STAGES[2:])
        self.advance("main_committed", quote=measured)
        next_cut = self.cut()
        low, _ = import_budget(next_cut, self.proposal, labels=STAGES[3:], quota=0)
        self.deny("local_committed", "capacity_not_admitted", quote=low)

    def test_five_plus_one_quota_is_counted_only_when_present(self):
        reserve = write(self.directory/"reserve", b"r"*12000)
        paths = []
        source, _ = read_import_source(self.proposal.protected_path.read_bytes(), "STANDARD", VERSIONS, "TEST")
        for offset in range(5):
            copy = {**source, "backupId": ident(15600+offset)}
            paths.append(write(self.directory/f"local-{offset}.none", pack(copy)))
        sizes = tuple(path.stat().st_size for path in paths)
        _, base = import_budget(self.initial, self.proposal, reserve=reserve.stat().st_size)
        _, full = import_budget(self.initial, self.proposal, copies=sizes[:4], candidate=sizes[4],
                                reserve=reserve.stat().st_size)
        for stage in STAGES:
            self.assertEqual(full[stage]["peakCutBytes"] - base[stage]["peakCutBytes"], sum(sizes))
            self.assertEqual(full[stage]["recoveryReserveBytes"], 12000)
            self.assertGreater(full[stage]["noneBytes"], full[stage]["payloadBytes"])
        self.assertGreater(full["main_committed"]["previousCoexistingBytes"], 0)
        self.assertEqual(full["final"]["previousCoexistingBytes"], 0)
        self.assertEqual(reserve.read_bytes(), b"r"*12000)
        self.import_measurements = {"standardProtected": base, "conditionalFourPlusOne": full}

    def test_old_ordinary_writer_wins_only_before_root_prepared(self):
        before = self.cut()
        after = deepcopy(before)
        player = after.main["players"][0]
        player.update(displayName="Inne imię", normalizedName="inne imię", revision=player["revision"]+1)
        after.root.update(businessRevision=2, recoveryRevision=2, technicalRevision=3)
        audited(after.main, "PLAYER_RENAMED", 3, {"playerId": player["id"], "previousName": "Żaneta", "newName": "Inne imię"},
                business=2, player=player["id"], phase="NON_PHYSICAL")
        after.main["auditEvents"][-1]["receipt"]["recoveryRevision"] = 2
        self.store.compare_and_commit(before, after)
        self.deny("root_prepared", "stale_cas", expected=before.stamp())
        self.deny("root_prepared", "stale_business_revision")
        another = self.directory/"another"
        another.mkdir()
        original, _ = proposal_files(another)
        self.store = self.coordinator.store = SQLiteStores(another, original)
        self.advance("root_prepared")
        self.assertFalse(ordinary_finance_allowed(self.cut()))
        stale = self.store.bytes()
        with self.assertRaisesRegex(ValueError, "store_cas"):
            self.store.compare_and_commit(before, after)
        self.assertEqual(self.store.bytes(), stale)

    def test_resume_after_main_without_input_file_and_no_early_activation(self):
        for stage in STAGES[:3]:
            self.advance(stage)
        self.proposal.source_path.unlink()
        activation = synthesize(DEFS["Command_TRANSFER_ACTIVATE"])
        for stage in ("local_committed", "final"):
            self.assertFalse(ordinary_finance_allowed(self.cut()))
            self.assertEqual(activation_barrier(self.cut(), activation), "import_not_final")
            self.advance(stage)
        self.assertEqual(activation_barrier(self.cut(), activation), "physical_controls_required")
        self.assertFalse(ordinary_finance_allowed(self.cut()))
        self.assertEqual(self.advance("read_final")["transitionStage"], "FINAL")

    def test_restore_never_resurrects_retired_or_conflicting_local(self):
        cut = self.cut()
        changed = deepcopy(cut)
        changed.root.update(authorityStatus="RETIRED", transferId=ident(15400))
        changed_local = deepcopy(changed.local)
        changed_local["context"].update(authorityStatus="RETIRED", transferId=ident(15400))
        changed_local.update(retiredTransferId=ident(15400), retiredBackupId=ident(15401), retiredChecksum="d"*64)
        self.store.compare_and_commit(cut, changed)
        self.store.compare_and_commit(changed, Cut(changed.main, changed_local))
        retired_binding = {**self.proposal.binding, "from": changed_local["context"]}
        self.deny("root_prepared", "authority_denied", proposal=replace(self.proposal, binding=retired_binding))
        self.assertFalse(ordinary_finance_allowed(self.cut()))
        broken = deepcopy(changed_local)
        broken["context"]["dataGenerationId"] = ident(15402)
        self.store.compare_and_commit(self.cut(), Cut(changed.main, broken))
        self.deny("root_prepared", "root_local_conflict")
