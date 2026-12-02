"""Small SQLite experiment for spec-level durability and failure boundaries.

Rows in this model are synthetic labels. SQLite is the oracle for transaction
visibility and rollback. This does not model IndexedDB, SW, or physical devices.
"""

from contextlib import contextmanager
from dataclasses import dataclass
import sqlite3

SCHEMA = """
CREATE TABLE root (id INTEGER PRIMARY KEY CHECK(id=1), generation TEXT, epoch INTEGER,
                   fence INTEGER, business INTEGER, recovery INTEGER, technical INTEGER);
INSERT INTO root VALUES(1, 'source', 1, 1, 0, 0, 0);
CREATE TABLE intent (id TEXT PRIMARY KEY, phase TEXT, active TEXT UNIQUE,
                     generation TEXT, authorized_generation TEXT, observation TEXT);
CREATE TABLE facts (intent TEXT PRIMARY KEY, effect TEXT);
CREATE TABLE ledger (event TEXT PRIMARY KEY, signed_cents INTEGER);
CREATE TABLE movement (event TEXT PRIMARY KEY, quantity INTEGER);
CREATE TABLE audit (request TEXT PRIMARY KEY, action TEXT, technical INTEGER UNIQUE);
CREATE TABLE receipt (generation TEXT, request TEXT, hash TEXT, outcome TEXT,
                      PRIMARY KEY(generation, request));
"""
PROJECTIONS = {"ledger", "movement", "audit", "receipt", "intent", "root"}


class Rejected(ValueError):
    pass


class InjectedFailure(RuntimeError):
    pass


@dataclass(frozen=True)
class Context:
    generation: str
    epoch: int
    fence: int
    business: int
    recovery: int
    technical: int


def connect(path):
    return sqlite3.connect(path, isolation_level=None, timeout=1)


class Experiment:
    def __init__(self, path):
        self.db = connect(path)
        # Represents external physical reality, which cannot roll back with DB.
        with self.db:
            self.db.executescript(SCHEMA)

    def close(self):
        self.db.close()

    def context(self):
        return Context(*self.db.execute(
            "SELECT generation, epoch, fence, business, recovery, technical FROM root"
        ).fetchone())

    def projection(self):
        return tuple((table, tuple(self.db.execute(f"SELECT * FROM {table} ORDER BY 1")))
                     for table in sorted(PROJECTIONS))

    @contextmanager
    def transaction(self):
        self.db.execute("BEGIN IMMEDIATE")
        try:
            yield
        except BaseException:
            self.db.execute("ROLLBACK")
            raise
        self.db.execute("COMMIT")

    @staticmethod
    def fault(point, requested):
        if point == requested:
            raise InjectedFailure(point)

    def request(self, context, key, digest, action, change, classification, fault=None):
        with self.transaction():
            now = self.context()
            if (context.generation, context.epoch, context.fence) != (now.generation, now.epoch, now.fence):
                raise Rejected("authority")
            receipt = self.db.execute("SELECT hash, outcome FROM receipt WHERE generation=? AND request=?",
                                      (now.generation, key)).fetchone()
            if receipt:
                if receipt[0] != digest:
                    raise Rejected("idempotency")
                return "REPLAY", receipt[1]
            if now != context:
                raise Rejected("CAS")
            self.fault("before_write", fault)
            outcome = change(now)
            self.fault("after_effect_before_receipt", fault)
            self.db.execute("UPDATE root SET business=business+?, recovery=recovery+?, technical=technical+1", (
                int(classification == "B"), int(classification in {"B", "R"}),
            ))
            self.db.execute("INSERT INTO audit VALUES(?,?,?)", (f"{now.generation}:{key}", action, now.technical + 1))
            self.db.execute("INSERT INTO receipt VALUES(?,?,?,?)", (now.generation, key, digest, outcome))
            self.fault("before_commit", fault)
        self.fault("after_commit", fault)
        return "WRITTEN", outcome

    def prepare(self, context, intent, fault=None):
        def change(now):
            try:
                self.db.execute("INSERT INTO intent VALUES(?, 'PREPARED', 'ACTIVE', ?, ?, NULL)",
                                (intent, now.generation, now.generation))
            except sqlite3.IntegrityError as exc:
                raise Rejected("active_intent") from exc
            return "PREPARED"

        return self.request(context, "prepare:" + intent, intent, "INTENT_PREPARED", change, "R", fault)

    def physical_action(self, intent, effect):
        # This models a separately committed, observed physical action.
        if self.db.in_transaction:
            raise AssertionError("physical action in database transaction")
        if self.db.execute("SELECT phase FROM intent WHERE id=?", (intent,)).fetchone() != ("PREPARED",):
            raise Rejected("no durable plan")
        try:
            self.db.execute("INSERT INTO facts VALUES(?, ?)", (intent, effect))
        except sqlite3.IntegrityError as exc:
            raise Rejected("no automatic replay") from exc

    def observe(self, context, intent, observation, fault=None):
        phase = "PHYSICAL_CONFIRMED" if observation == "FULL" else "RECOVERY_REQUIRED"

        def change(now):
            record = self.db.execute("SELECT phase, authorized_generation FROM intent WHERE id=?", (intent,)).fetchone()
            if record != ("PREPARED", now.generation):
                raise Rejected("observation scope")
            fact = self.db.execute("SELECT effect FROM facts WHERE intent=?", (intent,)).fetchone()
            if observation != "UNKNOWN" and (fact is None or fact[0] != observation):
                raise Rejected("unsupported physical observation")
            self.db.execute("UPDATE intent SET phase=?, observation=? WHERE id=?", (phase, observation, intent))
            return phase

        action = "INTENT_PHYSICAL_CONFIRMED" if phase == "PHYSICAL_CONFIRMED" else "INTENT_RECOVERY_REQUIRED"
        classification = "R" if phase == "PHYSICAL_CONFIRMED" else "B"
        return self.request(context, "observe:" + intent, observation, action, change, classification, fault)

    def finish(self, context, intent, fault=None):
        def change(now):
            record = self.db.execute("SELECT phase, authorized_generation, observation FROM intent WHERE id=?", (intent,)).fetchone()
            if record != ("PHYSICAL_CONFIRMED", now.generation, "FULL"):
                raise Rejected("recovery required")
            self.db.executemany("INSERT INTO ledger VALUES(?,?)", ((intent + ":cash", 100), (intent + ":pool", -100)))
            self.fault("between_ledger_and_movement", fault)
            self.db.execute("INSERT INTO movement VALUES(?,?)", (intent, 2))
            self.db.execute("UPDATE intent SET phase='COMMITTED', active=NULL WHERE id=?", (intent,))
            return "FINAL"

        return self.request(context, "finish:" + intent, intent, "INTENT_COMMITTED", change, "B", fault)

    def new_generation(self, generation):
        with self.transaction():
            self.db.execute(
                "UPDATE root SET generation=?, epoch=epoch+1, fence=fence+1, "
                "business=business+1, recovery=recovery+1, technical=technical+1", (generation,)
            )

    def authorize_recovery(self, context, intent, fault=None):
        def change(now):
            row = self.db.execute("SELECT active, generation, authorized_generation FROM intent WHERE id=?", (intent,)).fetchone()
            if not row or row[0] != "ACTIVE" or row[1] == now.generation or row[2] == now.generation:
                raise Rejected("recovery binding")
            self.db.execute("UPDATE intent SET phase='RECOVERY_REQUIRED', authorized_generation=? WHERE id=?",
                            (now.generation, intent))
            return "RECOVERY_REQUIRED"

        return self.request(context, "authorize:" + intent, intent, "INTENT_RECOVERY_AUTHORIZED", change, "B", fault)
