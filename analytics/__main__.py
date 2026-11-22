"""Command line entry point.

    python -m analytics simulate [--reset] [--seed N] [--months N]
    python -m analytics run [--no-workpaper] [--actor USER_ID] [--json]
    python -m analytics verify-chain
    python -m analytics tests          # list the control tests
"""

from __future__ import annotations

import argparse
import json
import sys
import time
from datetime import datetime, timezone

from . import audit_chain, controls, simulate
from .db import LOCAL_TZ, ROOT, connect, database_path


def _print(text: str) -> None:
    sys.stdout.write(text + "\n")


def cmd_simulate(args: argparse.Namespace) -> int:
    conn = connect(database_path(args.db))
    storage = ROOT / "storage" / "documents"
    if args.reset:
        with conn:
            removed = simulate.reset(conn, storage)
        _print(f"Removed {removed} simulated requests.")
    plan = simulate.run(conn, seed=args.seed, months=args.months, per_month=args.per_month)
    count = conn.execute("SELECT COUNT(*) FROM Document WHERE id LIKE 'sim_%'").fetchone()[0]
    _print(f"Simulated {count} requests over {args.months} months (seed {args.seed}).")
    _print("Planted: " + ", ".join(
        f"{k}={len(v)}" for k, v in vars(plan).items() if v))
    return 0


def cmd_run(args: argparse.Namespace) -> int:
    db_file = database_path(args.db)
    conn = connect(db_file)
    controls.require_tables(conn)
    started = int(time.time() * 1000)
    findings, summary = controls.run(conn)
    workpaper = None
    if not args.no_workpaper:
        from . import workpaper as wp  # openpyxl is only needed here
        stamp = datetime.now(timezone.utc).astimezone(LOCAL_TZ).strftime("%Y%m%d-%H%M%S")
        name = f"workpaper-{stamp}.xlsx"
        wp.write(ROOT / "analytics" / "out" / name, findings, summary, db_file.name)
        workpaper = name
    finished = int(time.time() * 1000)
    run_id = controls.save(conn, findings, summary, started, finished, workpaper)
    with conn:
        audit_chain.append(
            conn, occurred_at_ms=finished, action="ANALYTICS_RUN", actor_id=args.actor,
            actor_role="INTERNAL_AUDITOR" if args.actor else None, entity_type="analytics_run", entity_id=run_id,
            details={"findings": len(findings), "population": summary["population"]["documents"], "workpaper": workpaper},
        )
    if args.json:
        _print(json.dumps({"runId": run_id, "findings": len(findings), "workpaper": workpaper}))
        return 0
    _print(f"Run {run_id}: {summary['population']['documents']} requests, {len(findings)} findings "
           f"in {finished - started} ms")
    for t in summary["tests"]:
        _print(f"  {t['code']:<28} {t['severity']:<6} {t['findings']:>4}")
    b = summary["benford"]["firstDigit"]
    _print(f"  Benford first digit: MAD {b['mad']:.4f} ({b['conformity']})")
    _print(f"  Audit chain: {'intact' if summary['auditChain']['valid'] else 'BROKEN'} "
           f"({summary['auditChain']['events']} events)")
    if workpaper:
        _print(f"  Workpaper: analytics/out/{workpaper}")
    return 0


def cmd_verify(args: argparse.Namespace) -> int:
    report = audit_chain.verify(connect(database_path(args.db)))
    _print(f"{report.event_count} events, chain {'intact' if report.valid else 'BROKEN'}")
    for issue in report.issues:
        _print(f"  seq {issue['seq']}: {issue['problem']}")
    if report.clock_regressions:
        _print(f"  note: {len(report.clock_regressions)} events carry a timestamp earlier than their predecessor "
               f"(first at seq {report.clock_regressions[0]}); expected for back-dated seed data.")
    _print(f"  latest hash {report.latest_hash}")
    return 0 if report.valid else 1


def cmd_tests(_: argparse.Namespace) -> int:
    for t in controls.all_tests():
        _print(f"{t.code:<28} {t.severity:<6} {t.engine:<6} {t.title}")
    return 0


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="python -m analytics")
    parser.add_argument("--db", help="SQLite file (default: DATABASE_URL from .env)")
    sub = parser.add_subparsers(dest="command", required=True)

    p = sub.add_parser("simulate", help="add ~18 months of realistic history with planted irregularities")
    p.add_argument("--reset", action="store_true", help="remove a previous simulation first")
    p.add_argument("--seed", type=int, default=2026)
    p.add_argument("--months", type=int, default=18)
    p.add_argument("--per-month", type=int, default=55)
    p.set_defaults(func=cmd_simulate)

    p = sub.add_parser("run", help="run every control test and store the findings")
    p.add_argument("--no-workpaper", action="store_true")
    p.add_argument("--actor", help="user id recorded in the audit trail")
    p.add_argument("--json", action="store_true", help="machine-readable output (used by the web app)")
    p.set_defaults(func=cmd_run)

    sub.add_parser("verify-chain", help="recompute the audit hash chain").set_defaults(func=cmd_verify)
    sub.add_parser("tests", help="list control tests").set_defaults(func=cmd_tests)

    args = parser.parse_args(argv)
    return args.func(args)


if __name__ == "__main__":
    raise SystemExit(main())
