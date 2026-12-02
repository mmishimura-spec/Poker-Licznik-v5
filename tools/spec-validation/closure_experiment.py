"""SQLite probes for DEC-554 atomicity with only synthetic state and UUIDs."""

from atomicity import Experiment, Rejected
from capacity import compact
from closure_paths import CLOSURE_PATHS

SCHEMA = """
CREATE TABLE session(id TEXT PRIMARY KEY, game_number INTEGER NOT NULL);
CREATE TABLE roster(id TEXT PRIMARY KEY, session TEXT NOT NULL, selected INTEGER NOT NULL);
CREATE TABLE funding(id TEXT PRIMARY KEY, session TEXT NOT NULL, participant TEXT NOT NULL, closed INTEGER NOT NULL);
CREATE TABLE closure_proof(request TEXT PRIMARY KEY, audit_payload TEXT NOT NULL, intent_projection TEXT);
"""


class ClosureExperiment(Experiment):
    def __init__(self, path):
        super().__init__(path)
        self.db.executescript(SCHEMA)

    def closing_projection(self):
        tables = ("session", "roster", "funding", "closure_proof")
        return self.projection(), tuple(tuple(self.db.execute("SELECT * FROM " + name + " ORDER BY 1")) for name in tables)

    def close_scope(self, context, key, session, participant, closures, *, intent=None, fault=None):
        def change(now):
            if not self.db.execute("SELECT 1 FROM session WHERE id=?", (session,)).fetchone():
                raise Rejected("missing session")
            if participant is not None and not self.db.execute(
                "SELECT 1 FROM roster WHERE session=? AND id=? AND selected=1", (session, participant)
            ).fetchone():
                raise Rejected("missing selected participant")
            seen = set(row[0] for row in self.db.execute(
                "SELECT id FROM funding WHERE session=? AND closed=0 AND (? IS NULL OR participant=?)",
                (session, participant, participant),
            ))
            scoped = {row["fundingId"] for row in closures}
            if scoped != seen or len(closures) != len(scoped):
                raise Rejected("incomplete or reused closure")
            if intent is None and any(row["refundedCashCents"] for row in closures):
                raise Rejected("physical effect requires intent")
            if intent is not None:
                row = self.db.execute(
                    "SELECT phase, authorized_generation, observation FROM intent WHERE id=?", (intent,)
                ).fetchone()
                if row != ("PHYSICAL_CONFIRMED", now.generation, "FULL"):
                    raise Rejected("recovery required")
                self.db.execute("UPDATE intent SET phase='COMMITTED',active=NULL WHERE id=?", (intent,))
                cash = sum(row["refundedCashCents"] for row in closures)
                if cash:
                    self.db.executemany("INSERT INTO ledger VALUES (?,?)", ((key + ":cash", -cash), (key + ":reserve", cash)))
            self.db.executemany("UPDATE funding SET closed=1 WHERE id=?", ((value,) for value in sorted(scoped)))
            self.fault("after_funding_before_roster", fault)
            if participant is None:
                self.db.execute("DELETE FROM roster WHERE session=?", (session,))
                self.db.execute("DELETE FROM session WHERE id=?", (session,))
            else:
                self.db.execute("UPDATE roster SET selected=0 WHERE session=? AND id=?", (session, participant))
            audit_payload = compact(closures)
            self.db.execute("INSERT INTO closure_proof VALUES (?,?,?)", (key, audit_payload, audit_payload if intent else None))
            return branch["phase"]

        command = "GAME_CANCELLATION" if participant is None else "SESSION_PLAYER_REMOVE"
        name = "physical_final" if intent is not None else "record_final" if closures else "no_effect"
        branch = CLOSURE_PATHS[command]["branches"][name]
        action = "INTENT_COMMITTED" if intent is not None else branch["receipt"]
        digest = compact([session, participant, intent, closures])
        return self.request(context, key, digest, action, change, "B", fault)
