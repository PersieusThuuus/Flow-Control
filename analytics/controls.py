"""Run every control test and store the results where the web app can read them."""

from __future__ import annotations

import json
import re
import sqlite3
import time
import uuid
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any

from . import audit_chain, stats

SQL_DIR = Path(__file__).resolve().parent / "sql"


@dataclass
class Test:
    code: str
    title: str
    severity: str
    why: str
    engine: str  # "sql" or "python"
    source: str


@dataclass
class Finding:
    test: str
    severity: str
    score: float
    message: str
    document_id: str | None
    reference: str | None
    amount: int | None
    group_key: str | None
    detail: dict[str, Any] = field(default_factory=dict)


PYTHON_TESTS = [
    Test("BENFORD_FIRST_TWO", "Amounts over-represented under Benford's law", "LOW",
         "First-two-digit test on every amount. Invented or threshold-driven amounts bunch up in a few bins; "
         "the run summary carries the full first-digit and first-two-digit tables.", "python", "stats.benford_hits"),
    Test("AMOUNT_OUTLIER", "Amount far outside its category", "MEDIUM",
         "Modified z-score on log(amount) per category (median and MAD, so the outliers cannot hide themselves).",
         "python", "stats.outlier_hits"),
    Test("SUPPLIER_NEAR_DUPLICATE", "Same supplier under two spellings", "MEDIUM",
         "Supplier names compared after removing legal forms and punctuation (RapidFuzz token sort ratio >= 88). "
         "Split spellings defeat duplicate and concentration checks.", "python", "stats.supplier_hits"),
]


def load_sql_tests() -> list[Test]:
    tests = []
    for path in sorted(SQL_DIR.glob("*.sql")):
        text = path.read_text(encoding="utf-8")
        header: dict[str, str] = {}
        current = None
        for line in text.splitlines():
            if not line.startswith("--"):
                break
            m = re.match(r"--\s*(\w+):\s*(.*)", line)
            if m:
                current = m.group(1)
                header[current] = m.group(2).strip()
            elif current:
                header[current] += " " + line[2:].strip()
        tests.append(Test(header["code"], header["title"], header["severity"], header.get("why", ""), "sql", path.name))
    return tests


def all_tests() -> list[Test]:
    return load_sql_tests() + PYTHON_TESTS


def _run_sql(conn: sqlite3.Connection, test: Test) -> list[Finding]:
    sql = (SQL_DIR / test.source).read_text(encoding="utf-8")
    out = []
    for r in conn.execute(sql).fetchall():
        out.append(Finding(
            test.code, test.severity, float(r["score"] or 0), r["message"], r["document_id"], r["reference"],
            r["amount"], r["group_key"], json.loads(r["detail"]) if r["detail"] else {},
        ))
    return out


def run(conn: sqlite3.Connection) -> tuple[list[Finding], dict[str, Any]]:
    findings: list[Finding] = []
    timings: dict[str, float] = {}
    for test in load_sql_tests():
        t0 = time.perf_counter()
        findings += _run_sql(conn, test)
        timings[test.code] = round((time.perf_counter() - t0) * 1000, 1)

    t0 = time.perf_counter()
    benford_hits, benford_tables = stats.benford_hits(conn)
    timings["BENFORD_FIRST_TWO"] = round((time.perf_counter() - t0) * 1000, 1)
    python_results = {"BENFORD_FIRST_TWO": benford_hits}
    for code, fn in (("AMOUNT_OUTLIER", stats.outlier_hits), ("SUPPLIER_NEAR_DUPLICATE", stats.supplier_hits)):
        t0 = time.perf_counter()
        python_results[code] = fn(conn)
        timings[code] = round((time.perf_counter() - t0) * 1000, 1)
    for test in PYTHON_TESTS:
        for h in python_results[test.code]:
            findings.append(Finding(test.code, test.severity, h.score, h.message, h.document_id, h.reference,
                                    h.amount, h.group_key, h.detail))

    chain = audit_chain.verify(conn)
    population = conn.execute(
        "SELECT COUNT(*) AS n, COALESCE(SUM(amount),0) AS total, MIN(createdAt) AS first, MAX(createdAt) AS last "
        "FROM Document WHERE status NOT IN ('DRAFT','CANCELLED')"
    ).fetchone()
    summary = {
        "population": {"documents": population["n"], "amount": population["total"],
                       "from": population["first"], "to": population["last"]},
        "benford": benford_tables,
        "thresholdBands": stats.threshold_bands(conn),
        "auditChain": {"valid": chain.valid, "events": chain.event_count, "latestHash": chain.latest_hash,
                       "issues": chain.issues, "clockRegressions": len(chain.clock_regressions)},
        "tests": [
            {**asdict(t), "findings": sum(1 for f in findings if f.test == t.code), "ms": timings.get(t.code)}
            for t in all_tests()
        ],
    }
    return findings, summary


def save(conn: sqlite3.Connection, findings: list[Finding], summary: dict[str, Any],
         started_ms: int, finished_ms: int, workpaper: str | None) -> str:
    run_id = "run_" + uuid.uuid4().hex[:20]
    with conn:
        conn.execute(
            "INSERT INTO AnalyticsRun (id, startedAt, finishedAt, status, population, summary, workpaperPath) "
            "VALUES (?, ?, ?, 'OK', ?, ?, ?)",
            (run_id, started_ms, finished_ms, summary["population"]["documents"],
             json.dumps(summary, ensure_ascii=False), workpaper),
        )
        conn.executemany(
            "INSERT INTO AnalyticsFinding (id, runId, testCode, severity, score, message, documentId, reference, amount, groupKey, detail) "
            "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            [("fnd_" + uuid.uuid4().hex[:20], run_id, f.test, f.severity, round(f.score, 4), f.message,
              f.document_id, f.reference, f.amount, f.group_key, json.dumps(f.detail, ensure_ascii=False))
             for f in findings],
        )
        # Keep the last ten runs; findings cascade.
        conn.execute(
            "DELETE FROM AnalyticsRun WHERE id NOT IN (SELECT id FROM AnalyticsRun ORDER BY startedAt DESC LIMIT 10)"
        )
    return run_id


def require_tables(conn: sqlite3.Connection) -> None:
    names = {r[0] for r in conn.execute("SELECT name FROM sqlite_master WHERE type='table'")}
    missing = {"AnalyticsRun", "AnalyticsFinding"} - names
    if missing:
        raise SystemExit(f"Tables {sorted(missing)} are missing. Run `bun run db:push` first.")
