"""Independent re-implementation of the audit hash chain (src/server/audit.ts).

The point of having a second implementation in another language is that an
auditor can check the chain without trusting the application that wrote it:
read the table straight from SQLite, recompute every hash, compare.

hash = SHA-256(seq|prevHash|occurredAt ISO|actorId or SYSTEM|action|entityType|entityId|details)
"""

from __future__ import annotations

import hashlib
import json
import sqlite3
from dataclasses import dataclass, field
from typing import Any

from .db import iso_ms

GENESIS = "GENESIS"


def canonical_json(value: Any) -> str:
    """Match canonicalJson() in audit.ts: sorted keys, no whitespace."""
    return json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=False)


def compute_hash(
    seq: int,
    prev_hash: str,
    occurred_at_ms: int,
    actor_id: str | None,
    action: str,
    entity_type: str | None,
    entity_id: str | None,
    details: str | None,
) -> str:
    parts = [
        str(seq),
        prev_hash,
        iso_ms(occurred_at_ms),
        actor_id or "SYSTEM",
        action,
        entity_type or "",
        entity_id or "",
        details or "",
    ]
    return hashlib.sha256("|".join(parts).encode("utf-8")).hexdigest()


@dataclass
class ChainReport:
    valid: bool
    event_count: int
    latest_hash: str | None
    issues: list[dict[str, Any]] = field(default_factory=list)
    # Not a break of the chain, but worth a look: events whose timestamp is
    # earlier than the event before them.
    clock_regressions: list[int] = field(default_factory=list)


def verify(conn: sqlite3.Connection) -> ChainReport:
    rows = conn.execute(
        "SELECT seq, occurredAt, actorId, action, entityType, entityId, details, prevHash, hash "
        "FROM AuditEvent ORDER BY seq"
    ).fetchall()
    issues: list[dict[str, Any]] = []
    regressions: list[int] = []
    expected_seq, prev_hash, prev_time = 1, GENESIS, None
    for r in rows:
        if r["seq"] != expected_seq:
            issues.append({"seq": r["seq"], "problem": f"sequence gap, expected {expected_seq}"})
        if r["prevHash"] != prev_hash:
            issues.append({"seq": r["seq"], "problem": "prevHash does not point to the previous event"})
        recomputed = compute_hash(
            r["seq"], r["prevHash"], r["occurredAt"], r["actorId"], r["action"],
            r["entityType"], r["entityId"], r["details"],
        )
        if recomputed != r["hash"]:
            issues.append({"seq": r["seq"], "problem": "stored hash differs from recomputed hash"})
        if prev_time is not None and r["occurredAt"] < prev_time:
            regressions.append(r["seq"])
        prev_hash, expected_seq, prev_time = r["hash"], r["seq"] + 1, r["occurredAt"]
    return ChainReport(
        valid=not issues,
        event_count=len(rows),
        latest_hash=rows[-1]["hash"] if rows else None,
        issues=issues[:50],
        clock_regressions=regressions[:50],
    )


def append(
    conn: sqlite3.Connection,
    *,
    occurred_at_ms: int,
    action: str,
    actor_id: str | None = None,
    actor_role: str | None = None,
    entity_type: str | None = None,
    entity_id: str | None = None,
    details: Any = None,
) -> int:
    """Append one event to the chain. Caller owns the transaction."""
    last = conn.execute("SELECT seq, hash FROM AuditEvent ORDER BY seq DESC LIMIT 1").fetchone()
    seq = (last["seq"] if last else 0) + 1
    prev_hash = last["hash"] if last else GENESIS
    details_str = None if details is None else canonical_json(details)
    digest = compute_hash(seq, prev_hash, occurred_at_ms, actor_id, action, entity_type, entity_id, details_str)
    conn.execute(
        "INSERT INTO AuditEvent (seq, occurredAt, actorId, actorRole, action, entityType, entityId, details, ip, prevHash, hash) "
        "VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)",
        (seq, occurred_at_ms, actor_id, actor_role, action, entity_type, entity_id, details_str, prev_hash, digest),
    )
    return seq
