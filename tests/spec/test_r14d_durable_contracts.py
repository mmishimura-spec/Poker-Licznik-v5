"""R1.4D tests for durable witness shapes, scope, history and transport."""

from copy import deepcopy
import sqlite3
import unittest

import contracts
from backup import model_backup_errors, model_restore_funding_errors
from blocker_guards import exchange_boundary_errors
from capacity import Version, compact, measure, none_envelope, preflight
from domain import INDEXES, check_database, history_errors, review_candidate, same_index
from durable_proofs import funding_source_errors
from recovery_history import same_verified_effect
from schemas import RECORDS, validator
from test_domain import minimal_database
from test_funding import ident
from test_r14_history import restore_images
from test_r14c_lifecycle import audited, b03_images, b05_images, run_lifecycle
from test_structure import synthesize


def add_funding_claims(candidate):
    batch = candidate["cashReconciliations"][0]["resolutionEvidence"][0]
    source = batch["fundingProofs"][0]["references"][0]
    batch["fundingFactSources"] = [
        {"factId": fact["factId"], "fundingId": batch["fundingEvents"][0]["fundingId"],
         "source": deepcopy(source), "sourceFactId": ident(880 + position)}
        for position, fact in enumerate(batch["facts"])
    ]
    return batch


def documented_exchange():
    current, candidate, local, _ = b05_images()
    for data in (current, candidate):
        intent = data["operationIntents"][0]
        observation = intent["observations"][0]
        first, second, third, fourth = [row["observationMovementId"] for row in observation["chipMovements"]]
        observation["exchangeBoundaries"] = [
            {"exchangeId": ident(891), "movementIds": [first, third]},
            {"exchangeId": ident(892), "movementIds": [second, fourth]},
        ]
        scope = "ORIGINAL"
        audited(data, "RECOVERY_OBSERVATION_RECORDED", 3, {"intentId": intent["id"], "scope": scope,
                "observationId": observation["observationId"]}, business=2, intent=intent["id"],
                phase="NON_PHYSICAL", session_id=intent["sessionId"])
        if intent["resolutionEvidence"]:
            intent["resolutionEvidence"]["exchangeIds"] = [ident(891), ident(892)]
    return current, candidate, local


def transfer_images():
    source, _, target, local, transition = restore_images(*minimal_database())
    before = source["data"]["metadata"][0]
    transfer_id, recipient = ident(902), ident(903)
    before.update(authorityStatus="TRANSFER_PENDING", transferId=transfer_id)
    frozen = {**synthesize(RECORDS["deviceTransfers"]), "id": transfer_id, "databaseId": before["databaseId"],
              "sourceInstallationId": before["installationId"], "targetInstallationId": None,
              "sourceEpoch": before["authorityEpoch"], "targetEpoch": before["authorityEpoch"] + 1,
              "backupId": None, "checksum": None, "transferType": "PLANNED", "status": "PREPARING",
              "sourceBusinessRevision": before["businessRevision"], "sourceDataGenerationId": before["dataGenerationId"],
              "sourceRecoveryRevision": before["recoveryRevision"], "cashReconciliationId": None, "chipInventoryId": None,
              "sourceRetiredAt": None, "activatedAt": None, "completedAt": None}
    source["backupType"] = "TRANSFER"
    source["data"]["deviceTransfers"] = [frozen]
    envelope = none_envelope(compact(source))
    digest = envelope["checksum"]

    after = target["metadata"][0]
    binding = after["transition"]["binding"]
    start = {**binding["from"], "installationId": recipient, "databaseId": None, "dataGenerationId": None,
             "authorityStatus": "UNASSIGNED", "authorityEpoch": 0}
    end = {**binding["to"], "installationId": recipient, "transferId": transfer_id,
           "recoveryAuthorityBinding": {"reason": "PLANNED_TRANSFER", "transferId": transfer_id,
                                        "backupId": source["backupId"], "checksum": digest,
                                        "newGenerationId": after["dataGenerationId"]}}
    binding.update({"from": start, "to": end, "frozenChecksum": digest})
    after.update(end)
    local.update(context=start, transition=binding)
    audit = target["auditEvents"][-1]
    audit.update(installationId=recipient, requestScope=f"B:{recipient}")
    audit["receipt"].update(requestInstallationId=recipient, requestGenerationId=None)
    audit["payload"].update(mode="TRANSFER", transferId=transfer_id, sourceInstallationId=before["installationId"],
                            sourceRetiredConfirmed=True, checksum=digest, previousGenerationId=None)
    target["deviceTransfers"] = [{**frozen, "status": "RECOVERY_PENDING", "targetInstallationId": recipient,
                                  "backupId": source["backupId"], "checksum": digest}]
    return envelope, target, local, transition


class DurableContractTests(unittest.TestCase):
    def assertRule(self, issues, rule):
        self.assertTrue(any(rule in item for item in issues), issues)

    def test_dec557_strict_reference_and_locator_shape(self):
        _, candidate, _, _ = b03_images()
        batch = add_funding_claims(candidate)
        self.assertTrue(validator("CashControlEvidenceBatch").is_valid(batch))
        link = batch["fundingFactSources"][0]
        for field in link:
            self.assertFalse(validator("FundingFactSource").is_valid({key: value for key, value in link.items() if key != field}))
        self.assertFalse(validator("FundingFactSource").is_valid({**link, "verified": True}))
        self.assertFalse(validator("FundingFactSource").is_valid({**link, "source": {"kind": "MANUAL", "id": ident(50)}}))
        self.assertFalse(validator("CashControlEvidenceBatch").is_valid({**batch, "fundingFactSources": []}))

    def test_dec557_valid_shape_and_existing_reference_cannot_authorize_funding(self):
        current, candidate, local, _ = b03_images()
        add_funding_claims(candidate)
        status, retained, findings = review_candidate(current, candidate, local=local)
        self.assertEqual(status, "REJECTED")
        self.assertIs(retained, current)
        self.assertEqual({row[3] for row in findings}, {"durable_funding_source_trust_unapproved"})
        self.assertTrue(retained["metadata"][0]["safetyGates"]["cashCheckRequired"])
        results, unchanged, applied, _, _ = run_lifecycle(candidate, local)
        self.assertTrue(unchanged)
        self.assertFalse(applied)
        for stage in ("startup", "backup", "restore", "target_candidate"):
            self.assertRule(results[stage], "durable_funding_source_trust_unapproved")

    def test_dec557_requires_full_scope_real_reference_and_unique_source_across_generations(self):
        _, candidate, local, _ = b03_images()
        batch = add_funding_claims(candidate)
        other = deepcopy(batch)
        other.update(batchId=ident(893), dataGenerationId=ident(894))
        other["fundingFactSources"][0]["sourceFactId"] = batch["fundingFactSources"][0]["sourceFactId"].upper()
        other["fundingFactSources"][1]["source"]["id"] = ident(895)
        # Keep the second batch independent of the full posting fixture. This
        # test isolates the cross-batch source locator even after generation changes.
        other["fundingFactSources"][1]["fundingId"] = ident(896)
        candidate["cashReconciliations"][0]["resolutionEvidence"].append(other)
        index = {name: same_index(rows, INDEXES[name][0]) for name, rows in candidate.items()}
        findings = list(funding_source_errors(candidate, index))
        for rule in ("durable_funding_source_coverage", "durable_funding_source_reference",
                     "durable_funding_source_reused", "durable_funding_source_trust_unapproved"):
            self.assertRule(findings, rule)
        changed = deepcopy(candidate)
        changed["cashReconciliations"][0]["resolutionEvidence"][0]["fundingFactSources"].pop()
        self.assertRule(list(history_errors(candidate, changed)), "cash_history_changed")

    def test_dec558_observation_and_resolution_contracts_are_strict(self):
        _, candidate, _ = documented_exchange()
        intent = candidate["operationIntents"][0]
        observation = intent["observations"][0]
        self.assertTrue(validator("PhysicalObservation").is_valid(observation))
        self.assertFalse(validator("PhysicalObservation").is_valid({**observation, "exchangeBoundaries": []}))
        first = observation["exchangeBoundaries"][0]
        for changed in ({**first, "movementIds": []}, {**first, "claimed": True},
                        {**first, "movementIds": [first["movementIds"][0]] * 2}):
            self.assertFalse(validator("ObservedExchangeBoundary").is_valid(changed))
        proof = intent["resolutionEvidence"]
        self.assertTrue(validator("ResolutionEvidence").is_valid(proof))
        self.assertFalse(validator("ResolutionEvidence").is_valid({**proof, "exchangeIds": [ident(891)] * 2}))

    def test_dec558_retained_boundaries_admit_two_exchanges_through_cold_restore(self):
        current, candidate, local = documented_exchange()
        self.assertEqual(list(check_database(current, local=local)), [])
        self.assertEqual(review_candidate(current, candidate, local=local), ("VALIDATED", candidate, ()))
        findings, unchanged, applied, source, target = run_lifecycle(candidate, local)
        self.assertTrue(unchanged)
        self.assertTrue(applied)
        self.assertTrue(all(result == [] for result in findings.values()), findings)
        self.assertEqual(source["data"]["operationIntents"], target["operationIntents"])
        self.assertEqual(source["data"]["chipMovements"], target["chipMovements"])

    def test_dec558_rejects_retroactive_groups_even_if_postings_balance(self):
        current, candidate, local = documented_exchange()
        old = current["operationIntents"][0]["observations"][0]
        del old["exchangeBoundaries"]
        self.assertEqual(list(check_database(candidate, local=local)), [])
        status, retained, findings = review_candidate(current, candidate, local=local)
        self.assertEqual(status, "RECOVERY_REQUIRED")
        self.assertIs(retained, current)
        self.assertRule(findings, "exchange_observation_not_previously_stored")
        self.assertTrue(retained["metadata"][0]["safetyGates"]["chipInventoryRequired"])

    def test_dec558_refuses_missing_duplicate_unowned_and_crossed_membership(self):
        _, valid, local = documented_exchange()
        mutations = (
            ("durable_exchange_observation_receipt", lambda d, o, p: d["auditEvents"].pop()),
            ("durable_exchange_selection", lambda d, o, p: p.update(exchangeIds=[ident(891)])),
            ("durable_exchange_fact_membership", lambda d, o, p: o[1]["movementIds"].append(o[0]["movementIds"][0])),
            ("durable_exchange_fact_membership", lambda d, o, p: o[1]["movementIds"].append(ident(899))),
            ("durable_exchange_fact_membership", lambda d, o, p: o[1].update(exchangeId=o[0]["exchangeId"].upper())),
            ("durable_exchange_selection", lambda d, o, p: p["exchangeIds"].append(o[0]["exchangeId"].upper())),
            ("exchange_boundary_unbalanced", lambda d, o, p: swap_edges(o)),
        )
        for expected, mutate in mutations:
            with self.subTest(expected=expected):
                data = deepcopy(valid)
                intent = data["operationIntents"][0]
                mutate(data, intent["observations"][0]["exchangeBoundaries"], intent["resolutionEvidence"])
                self.assertRule(list(check_database(data, local=local)), expected)

    def test_dec556_revalidation_rejects_evidence_removed_from_checksummed_backup(self):
        _, candidate, local = documented_exchange()
        source, envelope, target, target_local, transition = restore_images(candidate, local)
        self.assertEqual(list(model_restore_funding_errors(compact(envelope).encode(), target, target_local, transition, {1}, "TEST")), [])
        del source["data"]["operationIntents"][0]["observations"][0]["exchangeBoundaries"]
        replaced = compact(none_envelope(compact(source))).encode()
        self.assertRule(list(model_backup_errors(replaced, {1}, "TEST")), "durable_exchange_selection")
        self.assertRule(list(model_restore_funding_errors(replaced, target, target_local, transition, {1}, "TEST")),
                        "durable_exchange_selection")

    def test_dec556_restore_preserves_a_valid_but_differently_renamed_boundary(self):
        _, candidate, local = documented_exchange()
        _, envelope, target, target_local, transition = restore_images(candidate, local)
        intent = target["operationIntents"][0]
        intent["observations"][0]["exchangeBoundaries"][0]["exchangeId"] = ident(916)
        intent["resolutionEvidence"]["exchangeIds"][0] = ident(916)
        self.assertEqual(list(check_database(target, local=target_local)), [])
        findings = list(model_restore_funding_errors(compact(envelope).encode(), target, target_local, transition, {1}, "TEST"))
        self.assertIn(("V4", "DBI-30", "restore_retained_funding_changed", "operationIntents"), findings)

    def test_dec556_transfer_checks_frozen_source_and_installs_only_pending_authority(self):
        envelope, target, local, transition = transfer_images()
        raw = compact(envelope).encode()
        self.assertEqual(list(model_backup_errors(raw, {1}, "TEST")), [])
        self.assertEqual(list(model_restore_funding_errors(raw, target, local, transition, {1}, "TEST")), [])
        row = target["metadata"][0]
        self.assertEqual(row["authorityStatus"], "RECOVERY_PENDING")
        self.assertTrue(row["safetyGates"]["cashCheckRequired"])
        self.assertTrue(row["safetyGates"]["chipInventoryRequired"])
        target["deviceTransfers"][0]["checksum"] = "a" * 64
        self.assertRule(list(model_restore_funding_errors(raw, target, local, transition, {1}, "TEST")),
                        "transfer_imported_evidence_context")

    def test_dec556_transfer_and_standard_restore_are_disjoint(self):
        _, envelope, target, target_local, transition = restore_images()
        changed = deepcopy(target["auditEvents"][-1]["payload"])
        changed.update(mode="TRANSFER", transferId=ident(902), sourceInstallationId=ident(903),
                       sourceRetiredConfirmed=True)
        target["auditEvents"][-1]["payload"] = changed
        self.assertRule(list(model_restore_funding_errors(compact(envelope).encode(), target, target_local,
                                                          transition, {1}, "TEST")), "restore_evidence_transport_mode")

    def test_dec556_observation_and_terminal_effects_are_atomic_in_fault_probe(self):
        current, candidate, local = documented_exchange()
        self.assertEqual(review_candidate(current, candidate, local=local), ("VALIDATED", candidate, ()))
        tables = ("operationIntents", "chipMovements", "metadata", "auditEvents")
        with sqlite3.connect(":memory:") as db:
            db.execute("CREATE TABLE model_image(name TEXT PRIMARY KEY, payload TEXT NOT NULL)")
            original = [(name, compact(current[name])) for name in tables]
            final = [(name, compact(candidate[name])) for name in tables]
            db.executemany("INSERT INTO model_image VALUES (?, ?)", original)
            db.commit()
            for cut in range(1, len(tables) + 1):
                with self.subTest(cut=cut), self.assertRaises(RuntimeError), db:
                    for name, payload in final[:cut]:
                        db.execute("UPDATE model_image SET payload=? WHERE name=?", (payload, name))
                    raise RuntimeError("interruption before commit")
                self.assertEqual(dict(db.execute("SELECT * FROM model_image")), dict(original))
            with db:
                db.executemany("UPDATE model_image SET payload=? WHERE name=?", ((payload, name) for name, payload in final))
            self.assertEqual(dict(db.execute("SELECT * FROM model_image")), dict(final))

    def test_dec556_preflight_counts_boundary_fields_in_snapshot_and_envelopes(self):
        _, candidate, local = documented_exchange()
        snapshot, *_ = restore_images(candidate, local)
        without = deepcopy(snapshot)
        intent = without["data"]["operationIntents"][0]
        del intent["observations"][0]["exchangeBoundaries"]
        del intent["resolutionEvidence"]["exchangeIds"]
        measured, smaller = measure(snapshot), measure(without)
        for metric in ("payload_bytes", "none_bytes", "password_bytes"):
            self.assertGreater(getattr(measured, metric), getattr(smaller, metric))
        version = Version(snapshot["dataGenerationId"], snapshot["businessRevision"], snapshot["recoveryRevision"],
                          snapshot["data"]["metadata"][0]["technicalRevision"])
        expected = {"terminal", "backup"}
        self.assertEqual(preflight(version, version, expected, {"terminal": measured}, 10000, 1000).status, "RESTRICTED")
        images = {"terminal": measured, "backup": measured}
        self.assertEqual(preflight(version, version, expected, images, measured.none_bytes - 1, measured.none_bytes).status,
                         "BLOCKED")
        self.assertEqual(preflight(version, version, expected, images, measured.none_bytes, measured.none_bytes).status, "PASS")

    def test_dec558_cancelled_exchange_still_requires_a_group_for_compensated_facts(self):
        _, data, _ = documented_exchange()
        intent = data["operationIntents"][0]
        observation = intent["observations"][0]
        first, _, opposite, _ = observation["chipMovements"]
        opposite.update(colorId=first["colorId"], denominationCents=first["denominationCents"], quantity=first["quantity"])
        observation["chipMovements"] = [first, opposite]
        proof = intent["resolutionEvidence"]
        proof["chipAssignments"] = []
        first_ref, opposite_ref = (
            {"observationId": observation["observationId"], "observationMovementId": row["observationMovementId"]}
            for row in (first, opposite)
        )
        proof["chipCompensations"] = [{"firstFact": first_ref, "oppositeFact": opposite_ref, "quantity": first["quantity"]}]
        data["chipMovements"] = [row for row in data["chipMovements"] if row["operationIntentId"] != intent["id"]]
        index = {"chipMovements": same_index(data["chipMovements"], "id")}
        self.assertRule(list(exchange_boundary_errors(data, index, {})), "exchange_boundary_unproven")
        group = {(observation["observationId"], row["observationMovementId"]) for row in (first, opposite)}
        self.assertEqual(list(exchange_boundary_errors(data, index, {intent["id"]: [group]})), [])

    def test_dec558_reverification_must_preserve_physical_groups_as_well_as_totals(self):
        _, data, _ = documented_exchange()
        original = data["operationIntents"][0]["observations"][0]
        modified = deepcopy(original)
        self.assertTrue(same_verified_effect(original, modified))
        swap_edges(modified["exchangeBoundaries"])
        self.assertFalse(same_verified_effect(original, modified))


def swap_edges(groups):
    first, second = groups
    first["movementIds"][1], second["movementIds"][1] = second["movementIds"][1], first["movementIds"][1]
