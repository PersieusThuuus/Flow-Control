"""Build a throwaway database with the real schema and the demo workflow configuration."""

from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path

import pytest

from analytics import simulate
from analytics.db import connect

SCHEMA = Path(__file__).with_name("schema.sql")
NOW = 1_790_000_000_000  # fixed clock: 2026-09-21

DEPARTMENTS = ["PUR", "FIN", "ACC", "TRES", "OPS", "ITD", "HRD", "AUD", "EXE"]
CATEGORIES = {
    "PURCHASE_ORDER": ["Supplier quotation", "Budget line reference", "Purchase requisition approval"],
    "SUPPLIER_INVOICE": ["Original invoice", "Delivery note", "Purchase order reference"],
    "EXPENSE_REPORT": ["Itemized receipts"],
    "CONTRACT": ["Legal review note", "Counterparty KYC file"],
}
# Same stages, roles and amount conditions as prisma/seed.ts.
WORKFLOWS = {
    "PURCHASE_ORDER": [
        (10, "Department Manager Review", "DEPT_MANAGER", "DOCUMENT", None, None),
        (20, "Financial Control - Budget Verification", "FIN_CONTROLLER", "FIXED", "FIN", 10_000),
        (30, "Accounting Review", "ACCOUNTANT", "FIXED", "ACC", 10_000),
        (40, "General Director Authorization", "GENERAL_DIRECTOR", "FIXED", "EXE", 100_000),
        (50, "Treasury Payment Preparation", "TREASURY", "FIXED", "TRES", 100_000),
    ],
    "EXPENSE_REPORT": [
        (10, "Department Manager Review", "DEPT_MANAGER", "DOCUMENT", None, None),
        (20, "Financial Control Review", "FIN_CONTROLLER", "FIXED", "FIN", 5_000),
        (30, "Treasury Reimbursement", "TREASURY", "FIXED", "TRES", None),
    ],
    "CONTRACT": [
        (10, "Department Manager Review", "DEPT_MANAGER", "DOCUMENT", None, None),
        (20, "Financial Control Review", "FIN_CONTROLLER", "FIXED", "FIN", None),
        (20, "Accounting & Compliance Review", "ACCOUNTANT", "FIXED", "ACC", None),
        (30, "General Director Authorization", "GENERAL_DIRECTOR", "FIXED", "EXE", 200_000),
    ],
    "SUPPLIER_INVOICE": [
        (10, "Department Manager Review", "DEPT_MANAGER", "DOCUMENT", None, None),
        (20, "Financial Control Review", "FIN_CONTROLLER", "FIXED", "FIN", 5_000),
        (30, "Accounting Review", "ACCOUNTANT", "FIXED", "ACC", None),
        (40, "Treasury Payment Execution", "TREASURY", "FIXED", "TRES", 50_000),
    ],
}
USERS = [
    ("admin@flowcontrol.local", "SUPER_ADMIN", "EXE"),
    ("purchasing@flowcontrol.local", "PURCHASING", "PUR"),
    ("purchasing2@flowcontrol.local", "PURCHASING", "PUR"),
    ("manager.pur@flowcontrol.local", "DEPT_MANAGER", "PUR"),
    ("manager.ops@flowcontrol.local", "DEPT_MANAGER", "OPS"),
    ("controller@flowcontrol.local", "FIN_CONTROLLER", "FIN"),
    ("accountant@flowcontrol.local", "ACCOUNTANT", "ACC"),
    ("treasury@flowcontrol.local", "TREASURY", "TRES"),
    ("director@flowcontrol.local", "GENERAL_DIRECTOR", "EXE"),
    ("auditor@flowcontrol.local", "INTERNAL_AUDITOR", "AUD"),
]


def build_db(path: Path):
    conn = connect(path)
    conn.executescript(SCHEMA.read_text(encoding="utf-8"))
    with conn:
        for code in DEPARTMENTS:
            conn.execute("INSERT INTO Department (id, code, name, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?)",
                         (f"dep_{code}", code, code, NOW, NOW))
        for email, role, dept in USERS:
            conn.execute(
                "INSERT INTO User (id, email, name, passwordHash, role, departmentId, isActive, failedLogins, createdAt, updatedAt) "
                "VALUES (?, ?, ?, 'x', ?, ?, 1, 0, ?, ?)",
                (f"usr_{email.split('@')[0]}", email, email.split("@")[0].title(), role, f"dep_{dept}", NOW, NOW),
            )
        for code, evidence in CATEGORIES.items():
            conn.execute("INSERT INTO DocumentCategory (id, code, name, requiredEvidence, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, ?)",
                         (f"cat_{code}", code, code.replace("_", " ").title(), json.dumps(evidence), NOW, NOW))
        for code, stages in WORKFLOWS.items():
            conn.execute("INSERT INTO Workflow (id, code, name, categoryId, isActive, createdAt, updatedAt) VALUES (?, ?, ?, ?, 1, ?, ?)",
                         (f"wf_{code}", f"WF-{code}", code, f"cat_{code}", NOW, NOW))
            for i, (seq, name, role, scope, dept, min_amount) in enumerate(stages):
                conn.execute(
                    "INSERT INTO WorkflowStage (id, workflowId, sequence, name, approverRole, departmentScope, departmentId, "
                    "minAmount, isRequired, slaHours, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 48, ?, ?)",
                    (f"stg_{code}_{i}", f"wf_{code}", seq, name, role, scope, f"dep_{dept}" if dept else None,
                     min_amount, NOW, NOW),
                )
    return conn


@pytest.fixture()
def empty_db(tmp_path):
    conn = build_db(tmp_path / "test.db")
    yield conn
    conn.close()


@pytest.fixture(scope="module")
def simulated(tmp_path_factory):
    """A full simulation, shared by the detection tests (takes ~1 s)."""
    tmp = tmp_path_factory.mktemp("sim")
    conn = build_db(tmp / "sim.db")
    plan = simulate.run(conn, seed=7, months=12, per_month=45,
                        end=datetime.fromtimestamp(NOW / 1000, tz=timezone.utc), storage_dir=tmp / "storage")
    yield conn, plan
    conn.close()
