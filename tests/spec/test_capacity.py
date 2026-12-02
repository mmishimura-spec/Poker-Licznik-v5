"""Measured boundary cases, differential serialization and fail-closed reserve."""

import base64
from dataclasses import replace
import hashlib
import json
import random
import subprocess
import unittest

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from backup import read_snapshot
from capacity import (
    COUNT_LIMIT, DEPTH_LIMIT, FAMILIES, FILE_LIMIT, LIMITS, NONE_OVERHEAD, PASSWORD_NONE_MAX, PASSWORD_OVERHEAD,
    RECORD_LIMIT, Version, bytes_of, compact, limit_errors, measure, none_envelope, parse_strict, password_envelope,
    password_size, preflight,
)
from schemas import validator


class CapacityTests(unittest.TestCase):
    def test_exact_record_boundary_using_real_serialization(self):
        for size in (RECORD_LIMIT - 1, RECORD_LIMIT, RECORD_LIMIT + 1):
            with self.subTest(size=size):
                snapshot = {"data": {"example": [{"value": "a" * (size - len('{"value":""}'))}]}}
                actual = measure(snapshot)
                self.assertEqual(actual.record_bytes, size)
                self.assertEqual("record_bytes" in limit_errors(actual), size > RECORD_LIMIT)

    def test_all_numeric_limits_use_inclusive_bounds(self):
        for field in LIMITS._fields:
            with self.subTest(field=field):
                top = getattr(LIMITS, field)
                self.assertEqual(limit_errors(LIMITS._replace(**{field: top - 1})), [])
                self.assertEqual(limit_errors(LIMITS), [])
                self.assertEqual(limit_errors(LIMITS._replace(**{field: top + 1})), [field])
        self.assertEqual(COUNT_LIMIT, 5_000_000)

    def test_exact_password_boundaries_and_original_none_import(self):
        self.assertEqual((NONE_OVERHEAD, PASSWORD_OVERHEAD), (167, 216))
        self.assertEqual(PASSWORD_NONE_MAX, 201_326_414)
        self.assertEqual(password_size(PASSWORD_NONE_MAX - 1), FILE_LIMIT)
        self.assertEqual(password_size(PASSWORD_NONE_MAX), FILE_LIMIT)
        self.assertEqual(password_size(PASSWORD_NONE_MAX + 1), FILE_LIMIT + 4)
        legacy = LIMITS._replace(password_bytes=FILE_LIMIT + 4)
        self.assertEqual(limit_errors(legacy, require_password=False), [])
        self.assertEqual(limit_errors(legacy), ["password_bytes"])

    def test_deep_input_and_duplicate_keys_reject_at_both_levels(self):
        accepted = b"[" * DEPTH_LIMIT + b"{}" + b"]" * DEPTH_LIMIT
        with self.assertRaisesRegex(ValueError, "DEPTH"):
            parse_strict(accepted)
        parse_strict(b"[" * DEPTH_LIMIT + b"0" + b"]" * DEPTH_LIMIT)
        for raw in (b'{"id":1,"id":2}', br'{"x":true,"\u0078":false}', br'{"x":"\ud800"}',
                    b'\xef\xbb\xbf{}', b'{"num":NaN}', b'{"num":1e9999}', b'{"num":9007199254740991.1}', b'\xff'):
            with self.subTest(raw=raw):
                with self.assertRaises(ValueError):
                    parse_strict(raw)

    def test_actual_payload_checksum_and_outer_prefix_whitespace(self):
        payload = ' { "text": "polski \\u0142" }\n'
        envelope = none_envelope(payload)
        outer = (" \n" + compact(envelope) + "\t ").encode("utf-8")
        decoded = parse_strict(outer)
        self.assertTrue(validator("HomeBackupV1").is_valid(decoded))
        self.assertEqual(decoded["checksum"], hashlib.sha256(payload.encode("utf-8")).hexdigest())
        inner = parse_strict(decoded["payload"].encode())
        self.assertNotEqual(decoded["checksum"], hashlib.sha256(compact(inner).encode()).hexdigest())

    def test_json_stringify_differential_against_node(self):
        rng = random.Random(553)
        choices = 'zażółć 😀界/"\\\n\t\x00\u2028\u2029'
        values = [0.0, -0.0, 0.000001, 0.0000001, 0.00001, 1000000000000.1, 9007199254740991, 8e-90]
        values += [rng.randrange(0, 1_000_001) / 10_000 for _ in range(500)]
        values += ["".join(rng.choices(choices, k=rng.randrange(50))) for _ in range(200)]
        payload = {"data": {"example": [{"text": v} for v in values]}}
        result = subprocess.run(
            ["node", "-e", "let p=JSON.stringify(JSON.parse(require('node:fs').readFileSync(0,'utf8')));"
             "process.stdout.write(JSON.stringify([p,Buffer.byteLength(p),Buffer.byteLength(JSON.stringify(p))-2]));"],
            input=json.dumps(payload, ensure_ascii=False), text=True, capture_output=True, check=True,
        )
        expected, raw, escaped = json.loads(result.stdout)
        self.assertEqual(compact(payload), expected)
        sizes = measure(payload)
        self.assertEqual((sizes.payload_bytes, sizes.none_bytes), (raw, NONE_OVERHEAD + escaped))

    def test_actual_aes_gcm_tag_envelope_size_and_authentication(self):
        none = compact(none_envelope('{"data":{"players":[{"name":"Żółć \\"♠\\""}]}}')).encode("utf-8")
        password = "wyłącznie-testowe hasło".encode("utf-8")
        salt, iv = bytes(range(16)), bytes(range(12))
        aad = b"POKER_LICZNIK_HOME_BACKUP:1:PASSWORD"
        key = hashlib.pbkdf2_hmac("sha256", password, salt, 600_000, dklen=32)
        cipher = AESGCM(key)
        ciphertext = cipher.encrypt(iv, none, aad)
        envelope = password_envelope(*(base64.b64encode(value).decode() for value in (salt, iv, ciphertext)))
        self.assertTrue(validator("HomeBackupV1").is_valid(envelope))
        self.assertEqual(len(ciphertext), len(none) + 16)
        self.assertEqual(bytes_of(compact(envelope)), password_size(len(none)))
        self.assertEqual(cipher.decrypt(iv, ciphertext, aad), none)
        with self.assertRaises(InvalidTag):
            cipher.decrypt(iv, ciphertext[:-1] + bytes([ciphertext[-1] ^ 1]), aad)
        raw = compact(envelope).encode()
        self.assertEqual(read_snapshot(raw, password=password.decode()), parse_strict(parse_strict(none)["payload"].encode()))
        with self.assertRaisesRegex(ValueError, "BACKUP_AUTHENTICATION_FAILED"):
            read_snapshot(raw, password="błędne testowe hasło")

    def test_backup_rejects_bad_checksum_before_duplicate_payload_keys(self):
        payload = '{"id":0,"id":1}'
        wrong = {**none_envelope(payload), "checksum": "0" * 64}
        with self.assertRaisesRegex(ValueError, "BACKUP_CHECKSUM_MISMATCH"):
            read_snapshot(compact(wrong).encode())
        with self.assertRaisesRegex(ValueError, "DUPLICATE_KEY"):
            read_snapshot(compact(none_envelope(payload)).encode())

    def test_preflight_fails_closed_for_each_missing_and_unknown_image_family(self):
        current = Version("generation", 1, 2, 3)
        for name, stages in FAMILIES.items():
            kept = {stage: LIMITS for stage in stages}
            with self.subTest(name=name):
                self.assertEqual(preflight(current, current, stages, kept, 500, 300).status, "PASS")
                stage = sorted(stages)[0]
                self.assertEqual(preflight(current, current, stages, {**kept, stage: None}, 500, 300).status, "RESTRICTED")
                del kept[stage]
                self.assertEqual(preflight(current, current, stages, kept, 500, 300).status, "RESTRICTED")

    def test_preflight_rechecks_t_and_generation_even_when_b_r_match(self):
        current = Version("generation", 1, 2, 3)
        for stale in (replace(current, technical=2), replace(current, generation="older"),
                      replace(current, recovery=1), replace(current, business=0)):
            self.assertEqual(preflight(stale, current, {"settlement"}, {"settlement": LIMITS}, 300, 100).status, "RESTRICTED")

    def test_preflight_refuses_new_commit_without_capacity_and_does_not_sum_worlds(self):
        current = Version("generation", 1, 2, 3)
        variants = {"refund": LIMITS, "keep": LIMITS, "settle": LIMITS}
        self.assertEqual(preflight(current, current, variants, variants, 500, 500).status, "PASS")
        self.assertEqual(preflight(current, current, variants, variants, 499, 500).status, "BLOCKED")
        self.assertEqual(preflight(current, current, variants, variants, None, 500).status, "RESTRICTED")
        invalid = {**variants, "refund": LIMITS._replace(record_bytes=RECORD_LIMIT + 1)}
        self.assertEqual(preflight(current, current, variants, invalid, 500, 500).reasons, ("record_bytes",))

    def test_growing_retained_history_is_measured_instead_of_count_limited(self):
        evidence = {"proof": 'ż"\\' * 3_000, "issued": [{"colorId": "c", "quantity": 2}]}
        stages = [{"data": {"cash": [{"history": [evidence] * n}]}} for n in (2, 10, 120)]
        observed = [measure(stage) for stage in stages]
        self.assertLess(observed[0].record_bytes, observed[1].record_bytes)
        self.assertLess(observed[1].record_bytes, observed[2].record_bytes)
        self.assertNotIn("record_bytes", limit_errors(observed[1]))
        self.assertIn("record_bytes", limit_errors(observed[2]))
