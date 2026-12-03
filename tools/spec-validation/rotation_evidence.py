"""Filesystem-backed specification model for DEC-560 A1–A5.

The test store packs ArtifactRecord bytes and its optional RotationProof into
one atomic technical document. Its encoding cost is not an estimate of device
quota or a proposal for a production store.
"""

import base64
import os

from backup_evidence import read_import_source, verified_copy
from capacity import compact, parse_strict
from schemas import validator


class RotationModel:
    def __init__(self, path, supported, environment):
        self.path = path
        self.supported = supported
        self.environment = environment

    def load(self):
        if not self.path.exists():
            return {}
        return parse_strict(self.path.read_bytes(), limit=float("inf"))

    def commit(self, artifacts, fault):
        staged = self.path.with_suffix(".pending")
        with staged.open("wb") as stream:
            stream.write(compact(artifacts).encode("utf-8"))
            stream.flush()
            os.fsync(stream.fileno())
        fault("before_technical_commit")
        os.replace(staged, self.path)
        directory = os.open(self.path.parent, os.O_RDONLY)
        try:
            os.fsync(directory)
        finally:
            os.close(directory)
        fault("after_technical_commit")

    def read(self, identity):
        record = self.load().get(identity)
        if record is not None:
            return base64.b64decode(record["bytes"], validate=True)
        return None

    def stage(self, identity, raw, fault):
        snapshot, _ = read_import_source(raw, "STANDARD", self.supported, self.environment)
        if snapshot["backupId"] != identity or snapshot["backupType"] != "LOCAL":
            raise ValueError("artifact_identity_conflict")
        records = self.load()
        encoded = base64.b64encode(raw).decode("ascii")
        if identity in records:
            if records[identity]["bytes"] != encoded:
                raise ValueError("artifact_identity_conflict")
            return
        if len(records) >= 6:
            raise ValueError("rotation_slot_taken")
        records[identity] = {"bytes": encoded, "rotationProof": None}
        self.commit(records, fault)

    def plan(self, history, newest):
        """Use actual readback and the admitted chronological A4 order."""
        local = sorted((row for row in history if row["backupType"] == "LOCAL" and self.read(row["id"]) is not None),
                       key=lambda row: (row["createdAt"], row["technicalRevision"]))
        if not local or local[-1]["id"] != newest:
            raise ValueError("rotation_not_newest")
        verified = [row["id"] for row in local
                    if verified_copy(row, self.read(row["id"]), self.supported, self.environment)]
        if newest not in verified:
            raise ValueError("rotation_needs_verified")
        if len(verified) > 5:
            keys = {row["id"]: (row["createdAt"], row["technicalRevision"]) for row in local}
            if keys[verified[-6]] == keys[verified[-5]]:
                raise ValueError("rotation_unproven_order")
        return verified[:-5]

    def rotate(self, proof, history, expected_cas, read_cas, fault):
        """Under the caller's lock, recheck CAS before deletion and marker."""
        records = self.load()
        newest = proof["backupId"]
        marker = records[newest]["rotationProof"]
        if marker is not None:
            if marker == proof:
                return
            raise ValueError("rotation_proof_conflict")
        fault("before_rotation_cas")
        if expected_cas != read_cas():
            raise ValueError("rotation_stale_cas")
        victims = self.plan(history, newest)
        if not victims or victims != proof["removedBackupIds"]:
            raise ValueError("rotation_missing_proof")
        for identity in victims:
            del records[identity]
        records[newest]["rotationProof"] = proof
        self.commit(records, fault)

    def cleanup(self, proof, audit, fault):
        records = self.load()
        newest = proof["backupId"]
        if records[newest]["rotationProof"] != proof or not any(rotation_receipt_matches(proof, row) for row in audit):
            raise ValueError("rotation_needs_main_receipt")
        records[newest]["rotationProof"] = None
        self.commit(records, fault)


def rotation_receipt_matches(proof, event):
    if not validator("auditEvents").is_valid(event):
        return False
    payload, receipt = event["payload"], event["receipt"]
    return (
        payload["action"] == "LOCAL_BACKUP_ROTATED" and receipt is not None
        and receipt["kind"] == "STANDARD" and receipt["phase"] == "NON_PHYSICAL"
        and receipt["outcome"]["kind"] == "COMMITTED"
        and all(receipt[key] == proof[key] for key in ("commandId", "commandKey", "commandHash"))
        and receipt["resultReferenceIds"] == [event["id"]]
        and payload["backupId"] == proof["backupId"] and payload["removedBackupIds"] == proof["removedBackupIds"]
    )
