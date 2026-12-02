"""Fault-injection tests using two SQLite sessions and external-effect facts."""

from dataclasses import replace
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from atomicity import Experiment, InjectedFailure, Rejected, connect


class AtomicityTests(unittest.TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.path = Path(tmp.name) / "spec.sqlite"
        self.model = Experiment(self.path)
        self.addCleanup(self.model.close)
        self.reader = connect(self.path)
        self.addCleanup(self.reader.close)
        self.intent = "one"

    def prepare_and_confirm(self):
        self.model.prepare(self.model.context(), self.intent)
        self.model.physical_action(self.intent, "FULL")
        self.model.observe(self.model.context(), self.intent, "FULL")

    def test_fault_before_prepare_cannot_create_physical_effect(self):
        for phase in ("before_write", "after_effect_before_receipt", "before_commit"):
            with self.subTest(phase=phase):
                before = self.model.projection()
                with self.assertRaises(InjectedFailure):
                    self.model.prepare(self.model.context(), self.intent, fault=phase)
                self.assertEqual(self.model.projection(), before)
                self.assertEqual(self.reader.execute("SELECT COUNT(*) FROM intent").fetchone()[0], 0)
                with self.assertRaisesRegex(Rejected, "no durable plan"):
                    self.model.physical_action(self.intent, "FULL")

    def test_after_prepare_reply_loss_replays_without_new_effect(self):
        original = self.model.context()
        with self.assertRaises(InjectedFailure):
            self.model.prepare(original, self.intent, fault="after_commit")
        before_retry = self.model.projection()
        self.assertEqual(self.model.prepare(original, self.intent), ("REPLAY", "PREPARED"))
        self.assertEqual(self.model.projection(), before_retry)
        self.assertEqual(self.reader.execute("SELECT COUNT(*) FROM facts").fetchone()[0], 0)

    def test_second_writer_stale_cas_then_active_slot_conflict(self):
        original = self.model.context()
        self.model.prepare(original, self.intent)
        with self.assertRaisesRegex(Rejected, "CAS"):
            self.model.prepare(original, "two")
        with self.assertRaisesRegex(Rejected, "active_intent"):
            self.model.prepare(self.model.context(), "two")
        self.assertEqual(self.reader.execute("SELECT COUNT(*) FROM intent").fetchone()[0], 1)

    def test_after_physical_effect_before_confirmation_no_ledger_no_replay(self):
        self.model.prepare(self.model.context(), self.intent)
        self.model.physical_action(self.intent, "FULL")
        before = self.model.projection()
        for phase in ("before_write", "after_effect_before_receipt", "before_commit"):
            with self.subTest(phase=phase):
                with self.assertRaises(InjectedFailure):
                    self.model.observe(self.model.context(), self.intent, "FULL", fault=phase)
                self.assertEqual(self.model.projection(), before)
        with self.assertRaisesRegex(Rejected, "recovery required"):
            self.model.finish(self.model.context(), self.intent)
        with self.assertRaisesRegex(Rejected, "no automatic replay"):
            self.model.physical_action(self.intent, "FULL")
        self.assertEqual(self.reader.execute("SELECT COUNT(*) FROM ledger").fetchone()[0], 0)
        self.assertEqual(self.reader.execute("SELECT COUNT(*) FROM facts").fetchone()[0], 1)

    def test_after_confirmation_faults_aborts_all_ledger_chip_audit_receipt_rows(self):
        self.prepare_and_confirm()
        before = self.model.projection()
        for phase in ("before_write", "between_ledger_and_movement", "after_effect_before_receipt", "before_commit"):
            with self.subTest(phase=phase):
                with self.assertRaises(InjectedFailure):
                    self.model.finish(self.model.context(), self.intent, fault=phase)
                self.assertEqual(self.model.projection(), before)
                self.assertEqual(self.reader.execute("SELECT COUNT(*) FROM ledger").fetchone()[0], 0)

    def test_commit_reply_loss_replays_without_duplicate_physical_or_financial_effects(self):
        self.prepare_and_confirm()
        old = self.model.context()
        with self.assertRaises(InjectedFailure):
            self.model.finish(old, self.intent, fault="after_commit")
        committed = self.model.projection()
        self.assertEqual(self.model.finish(old, self.intent), ("REPLAY", "FINAL"))
        self.assertEqual(self.model.projection(), committed)
        self.assertEqual(self.reader.execute("SELECT COUNT(*),SUM(signed_cents) FROM ledger").fetchone(), (2, 0))
        self.assertEqual(self.reader.execute("SELECT COUNT(*) FROM movement").fetchone()[0], 1)
        self.assertEqual(self.reader.execute("SELECT COUNT(*) FROM facts").fetchone()[0], 1)

    def test_restore_generation_requires_new_authority_for_existing_intent(self):
        self.prepare_and_confirm()
        old = self.model.context()
        self.model.new_generation("restored")
        with self.assertRaisesRegex(Rejected, "authority"):
            self.model.finish(old, self.intent)
        with self.assertRaisesRegex(Rejected, "recovery required"):
            self.model.finish(self.model.context(), self.intent)
        self.assertEqual(self.model.authorize_recovery(self.model.context(), self.intent),
                         ("WRITTEN", "RECOVERY_REQUIRED"))
        self.assertEqual(self.reader.execute("SELECT generation,authorized_generation FROM intent").fetchone(), ("source", "restored"))
        with self.assertRaisesRegex(Rejected, "recovery required"):
            self.model.finish(self.model.context(), self.intent)
        self.assertEqual(self.reader.execute("SELECT COUNT(*) FROM ledger").fetchone()[0], 0)

    def test_stale_epoch_and_fence_rejected_even_for_existing_receipt(self):
        now = self.model.context()
        self.model.prepare(now, self.intent)
        for bad in (replace(now, epoch=0), replace(now, fence=0)):
            with self.subTest(bad=bad):
                with self.assertRaisesRegex(Rejected, "authority"):
                    self.model.prepare(bad, self.intent)

    def test_unknown_does_not_authorize_zero_net_or_commit_and_replays_original_status(self):
        self.model.prepare(self.model.context(), self.intent)
        key = self.model.context()
        with self.assertRaisesRegex(Rejected, "unsupported physical observation"):
            self.model.observe(key, self.intent, "NONE")
        self.assertEqual(self.model.observe(key, self.intent, "UNKNOWN"), ("WRITTEN", "RECOVERY_REQUIRED"))
        self.assertEqual(self.model.observe(key, self.intent, "UNKNOWN"), ("REPLAY", "RECOVERY_REQUIRED"))
        with self.assertRaisesRegex(Rejected, "idempotency"):
            self.model.observe(key, self.intent, "FULL")
        with self.assertRaisesRegex(Rejected, "recovery required"):
            self.model.finish(self.model.context(), self.intent)

    def test_revision_delta_for_b_r_t_and_abort(self):
        root = self.model.context()
        self.model.request(root, "backup", "hash", "BACKUP_VERIFIED", lambda _: "NON_PHYSICAL", "T")
        self.assertEqual(self.model.context(), replace(root, technical=1))
        self.model.prepare(self.model.context(), self.intent)
        self.assertEqual(self.model.context(), replace(root, technical=2, recovery=1))
        self.model.observe(self.model.context(), self.intent, "UNKNOWN")
        self.assertEqual(self.model.context(), replace(root, technical=3, recovery=2, business=1))
