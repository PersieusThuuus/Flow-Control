"""Generate a realistic approval history so the analytics have something to chew on.

The demo seed (prisma/seed.ts) creates eight documents: enough to click
through the workflow, far too few for any statistical test. This module adds
about eighteen months of activity routed through the *configured* workflows
(stages, amount conditions, approver roles are read from the database, not
hard-coded), then plants a known set of irregularities. Because we know what
was planted, the control tests can be checked against it (see tests/).

Everything written here is tagged: ids start with ``sim_`` and a single
HISTORY_IMPORTED event is appended to the audit chain. ``--reset`` removes it
all again.
"""

from __future__ import annotations

import hashlib
import json
import math
import random
import sqlite3
import uuid
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
from pathlib import Path

from . import audit_chain
from .db import LOCAL_TZ, ROOT, ms

PREFIX = "sim_"

# Categories that have a workflow in the seed, with an amount model.
# Log-normal amounts with a wide sigma follow Benford's law closely, which is
# what real spend looks like; the planted anomalies then stand out.
PROFILES = {
    "PURCHASE_ORDER": {"weight": 0.40, "median": 16_000, "sigma": 1.35, "lo": 600, "hi": 1_800_000},
    "SUPPLIER_INVOICE": {"weight": 0.32, "median": 12_000, "sigma": 1.30, "lo": 400, "hi": 1_200_000},
    "EXPENSE_REPORT": {"weight": 0.20, "median": 1_300, "sigma": 0.85, "lo": 60, "hi": 25_000},
    "CONTRACT": {"weight": 0.08, "median": 140_000, "sigma": 1.05, "lo": 15_000, "hi": 4_000_000},
}

SUPPLIERS = {
    "PURCHASE_ORDER": [
        "Atlas Technologies SARL", "Papeterie Centrale", "Sigma Bureautique", "Maghreb Office Supply",
        "Rif Informatique", "Oasis Mobilier", "Souss Equipements", "Delta Imprimerie",
        "Nord Electrique SA", "Casablanca Packaging", "Tensift Outillage",
    ],
    "SUPPLIER_INVOICE": [
        "Medina Facility Services", "Atlas Technologies SARL", "Atlas Consulting", "Sahara Logistique",
        "Agadir Transit", "Sigma Bureautique", "Rif Informatique", "Fes Nettoyage Pro",
        "Ifrane Telecom", "Nord Electrique SA", "Ocean Securite", "Delta Imprimerie",
    ],
    "CONTRACT": [
        "Atlas Consulting", "Medina Facility Services", "Ocean Securite", "Ifrane Telecom",
        "Cabinet Juridique Benjelloun", "Sahara Logistique",
    ],
}

EXPENSE_TOPICS = [
    "Mission Tanger client visit", "Training session Rabat", "Team lunch quarter close",
    "Taxi and train Marrakech audit", "Hotel Agadir supplier review", "Conference fee Casablanca",
    "Fuel and tolls site visit", "Office supplies urgent purchase",
]
PO_TOPICS = [
    "Laptops for new hires", "Printer consumables", "Office chairs", "Network switches",
    "Cleaning products", "Archive boxes", "Meeting room screens", "Software licences",
    "Spare parts maintenance", "Branded packaging", "Safety equipment", "Server rack upgrade",
]
INVOICE_TOPICS = [
    "Monthly facility services", "Freight and customs", "Telecom subscription", "Maintenance visit",
    "Consulting days", "Security guards", "Printing job", "IT support hours",
]
CONTRACT_TOPICS = [
    "Framework agreement", "Annual maintenance contract", "Security services contract",
    "Consulting engagement", "Transport services agreement",
]

# Extra people so requests come from more than one department.
EXTRA_USERS = [
    # (key, email, name, role, dept code, job title)
    ("ops_req", "s.benali@flowcontrol.local", "Salma Benali", "PURCHASING", "OPS", "Operations Buyer"),
    ("itd_req", "m.kettani@flowcontrol.local", "Mehdi Kettani", "PURCHASING", "ITD", "IT Procurement Officer"),
    ("itd_mgr", "y.lahlou@flowcontrol.local", "Yasmine Lahlou", "DEPT_MANAGER", "ITD", "Head of IT"),
    ("hrd_req", "i.sqalli@flowcontrol.local", "Imane Sqalli", "PURCHASING", "HRD", "HR Officer"),
    ("hrd_mgr", "t.berrada@flowcontrol.local", "Tarik Berrada", "DEPT_MANAGER", "HRD", "HR Manager"),
]

COMMENTS_APPROVE = [None, None, None, "OK", "Within budget.", "Checked against quotation.", "Fine for me.",
                    "Budget line confirmed.", "Supporting documents complete."]
COMMENTS_REJECT = ["No budget left on this line.", "Duplicate of an earlier request.",
                   "Quotation missing, please do not resubmit as is.", "Not a priority this quarter."]
COMMENTS_RETURN = ["Please attach the signed quotation.", "Amount does not match the invoice.",
                   "Wrong cost centre, please correct.", "Delivery note missing."]


@dataclass
class Plan:
    """What the simulator planted, so tests and the report can compare."""
    split_purchase_refs: list[list[str]] = field(default_factory=list)
    duplicate_payment_refs: list[list[str]] = field(default_factory=list)
    just_below_refs: list[str] = field(default_factory=list)
    off_hours_refs: list[str] = field(default_factory=list)
    rubber_stamp_refs: list[str] = field(default_factory=list)
    outlier_refs: list[str] = field(default_factory=list)
    waived_evidence_refs: list[str] = field(default_factory=list)
    near_duplicate_suppliers: list[list[str]] = field(default_factory=list)
    affinity: dict[str, str] = field(default_factory=dict)


def _id() -> str:
    return PREFIX + uuid.uuid4().hex[:20]


def _minimal_pdf(text: str) -> bytes:
    """A valid one-page PDF without any dependency (correct xref offsets)."""
    safe = text.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")
    stream = f"BT /F1 12 Tf 72 770 Td ({safe}) Tj ET".encode("latin-1", "replace")
    objects = [
        b"<< /Type /Catalog /Pages 2 0 R >>",
        b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R "
        b"/Resources << /Font << /F1 5 0 R >> >> >>",
        b"<< /Length " + str(len(stream)).encode() + b" >>\nstream\n" + stream + b"\nendstream",
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    ]
    out = bytearray(b"%PDF-1.4\n")
    offsets = []
    for i, body in enumerate(objects, start=1):
        offsets.append(len(out))
        out += f"{i} 0 obj\n".encode() + body + b"\nendobj\n"
    xref = len(out)
    out += f"xref\n0 {len(objects) + 1}\n0000000000 65535 f \n".encode()
    for off in offsets:
        out += f"{off:010d} 00000 n \n".encode()
    out += f"trailer\n<< /Size {len(objects) + 1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n".encode()
    return bytes(out)


def _business_time(rng: random.Random, day: datetime) -> datetime:
    """A local working-hours timestamp on the given day (moved off weekends)."""
    while day.weekday() >= 5:
        day += timedelta(days=1)
    minutes = int(rng.triangular(8 * 60 + 30, 18 * 60 + 30, 11 * 60))
    return day.replace(hour=minutes // 60, minute=minutes % 60, second=rng.randint(0, 59),
                       microsecond=rng.randint(0, 999) * 1000)


def _next_business_moment(rng: random.Random, t: datetime) -> datetime:
    """Push a timestamp into the next working window, like a real approver."""
    local = t.astimezone(LOCAL_TZ)
    if local.weekday() < 5 and 8 <= local.hour < 19:
        return t
    day = local.replace(hour=0, minute=0, second=0, microsecond=0) + timedelta(days=1 if local.hour >= 19 or local.weekday() >= 5 else 0)
    return _business_time(rng, day).astimezone(timezone.utc)


class Simulator:
    def __init__(self, conn: sqlite3.Connection, seed: int, storage_dir: Path):
        self.conn = conn
        self.rng = random.Random(seed)
        self.seed = seed
        self.storage_dir = storage_dir
        self.plan = Plan()
        self.ref_counter: dict[int, int] = {}
        self.doc_count = 0
        self.approval_count = 0
        self._load_reference_data()

    # ------------------------------------------------------------------ setup
    def _load_reference_data(self) -> None:
        c = self.conn
        self.departments = {r["code"]: r["id"] for r in c.execute("SELECT id, code FROM Department")}
        self.categories = {r["code"]: dict(r) for r in c.execute("SELECT id, code, requiredEvidence FROM DocumentCategory")}
        self.users = {r["email"]: dict(r) for r in c.execute("SELECT id, email, role, departmentId, passwordHash FROM User")}
        self.workflows: dict[str, dict] = {}
        for wf in c.execute("SELECT id, code, categoryId FROM Workflow WHERE isActive = 1"):
            stages = [dict(s) for s in c.execute(
                "SELECT id, sequence, name, approverRole, departmentScope, departmentId, minAmount, maxAmount, isRequired, slaHours "
                "FROM WorkflowStage WHERE workflowId = ? ORDER BY sequence", (wf["id"],))]
            cat_code = next(code for code, cat in self.categories.items() if cat["id"] == wf["categoryId"])
            self.workflows[cat_code] = {"id": wf["id"], "stages": stages}
        missing = [code for code in PROFILES if code not in self.workflows]
        if missing:
            raise SystemExit(f"No active workflow for {missing}; run the Prisma seed first.")
        for year_row in c.execute("SELECT reference FROM Document"):
            ref = year_row["reference"]
            try:
                _, year, number = ref.split("-")
                self.ref_counter[int(year)] = max(self.ref_counter.get(int(year), 0), int(number))
            except ValueError:
                continue

    def _ensure_extra_users(self, now: datetime) -> None:
        template = self.users["purchasing@flowcontrol.local"]["passwordHash"]
        for key, email, name, role, dept, title in EXTRA_USERS:
            if email in self.users:
                continue
            uid = PREFIX + "user_" + key
            self.conn.execute(
                "INSERT INTO User (id, email, name, passwordHash, role, jobTitle, departmentId, isActive, failedLogins, createdAt, updatedAt) "
                "VALUES (?, ?, ?, ?, ?, ?, ?, 1, 0, ?, ?)",
                (uid, email, name, template, role, title, self.departments[dept], ms(now), ms(now)),
            )
            self.users[email] = {"id": uid, "email": email, "role": role, "departmentId": self.departments[dept]}

    def _by_email(self, email: str) -> dict:
        return self.users[email]

    def _approver_for(self, stage: dict, doc_dept: str) -> dict:
        role = stage["approverRole"]
        candidates = [u for u in self.users.values() if u["role"] == role]
        if stage["departmentScope"] == "DOCUMENT":
            candidates = [u for u in candidates if u["departmentId"] == doc_dept]
        elif stage["departmentScope"] == "FIXED" and stage["departmentId"]:
            fixed = [u for u in candidates if u["departmentId"] == stage["departmentId"]]
            candidates = fixed or candidates
        if not candidates:
            raise RuntimeError(f"No user can act on stage {stage['name']} for department {doc_dept}")
        return candidates[0]

    def _path(self, category: str, amount: int) -> list[dict]:
        steps: dict[int, list[dict]] = {}
        for s in self.workflows[category]["stages"]:
            if s["minAmount"] is not None and amount < s["minAmount"]:
                continue
            if s["maxAmount"] is not None and amount > s["maxAmount"]:
                continue
            steps.setdefault(s["sequence"], []).append(s)
        return [{"sequence": seq, "stages": steps[seq]} for seq in sorted(steps)]

    def _next_reference(self, created: datetime) -> str:
        year = created.year
        self.ref_counter[year] = self.ref_counter.get(year, 0) + 1
        return f"DOC-{year}-{self.ref_counter[year]:05d}"

    # -------------------------------------------------------------- documents
    def create(
        self,
        *,
        category: str,
        amount: int,
        creator_email: str,
        created: datetime,
        supplier: str | None,
        title: str,
        outcome: str = "APPROVE",          # APPROVE | REJECT | RETURN_THEN_APPROVE | OPEN
        dwell_hours: list[float] | None = None,
        force_times: dict[int, datetime] | None = None,
        waive_evidence: str | None = None,
    ) -> str:
        rng = self.rng
        conn = self.conn
        creator = self._by_email(creator_email)
        dept = creator["departmentId"]
        cat = self.categories[category]
        evidence = json.loads(cat["requiredEvidence"] or "[]")
        provided = evidence if not waive_evidence else evidence[:-1]
        doc_id, ver_id = _id(), _id()
        reference = self._next_reference(created)
        pdf = _minimal_pdf(f"{reference}  {title}  {amount:,} MAD")
        sha = hashlib.sha256(pdf).hexdigest()
        storage_key = f"{PREFIX}{uuid.uuid4()}.pdf"
        self.storage_dir.mkdir(parents=True, exist_ok=True)
        (self.storage_dir / storage_key).write_bytes(pdf)

        path = self._path(category, amount)
        t_submit = created + timedelta(minutes=rng.randint(5, 240))
        approvals: list[tuple] = []
        cycle, status, inst_status, current_step, completed = 1, "IN_REVIEW", "IN_PROGRESS", 0, None
        return_count = 0
        step_start = t_submit
        reject_at = rng.randrange(len(path)) if outcome == "REJECT" else None
        return_at = rng.randrange(len(path)) if outcome == "RETURN_THEN_APPROVE" else None
        open_at = rng.randrange(len(path)) if outcome == "OPEN" else None

        step_index = 0
        while step_index < len(path):
            step = path[step_index]
            if open_at is not None and step_index == open_at:
                current_step = step_index
                break
            decisions = []
            for stage in step["stages"]:
                approver = self._approver_for(stage, dept)
                if force_times and step_index in force_times:
                    t = force_times[step_index]
                else:
                    hours = (dwell_hours[step_index] if dwell_hours and step_index < len(dwell_hours)
                             else rng.lognormvariate(math.log(14), 0.9))
                    t = _next_business_moment(rng, step_start + timedelta(hours=hours))
                decisions.append((stage, approver, t))
            action = "APPROVE"
            if reject_at is not None and step_index == reject_at:
                action = "REJECT"
            if return_at is not None and step_index == return_at and cycle == 1:
                action = "RETURN_FOR_CORRECTION"
            for stage, approver, t in decisions[:1] if action != "APPROVE" else decisions:
                comment = (rng.choice(COMMENTS_REJECT) if action == "REJECT"
                           else rng.choice(COMMENTS_RETURN) if action == "RETURN_FOR_CORRECTION"
                           else rng.choice(COMMENTS_APPROVE))
                approvals.append((
                    _id(), stage["id"], stage["name"], cycle, step_index, action, approver["id"], approver["role"],
                    approver["departmentId"], ver_id, sha, comment, ms(t),
                ))
            step_end = max(t for _, _, t in decisions)
            if action == "REJECT":
                status, inst_status, current_step, completed = "REJECTED", "REJECTED", step_index, step_end
                break
            if action == "RETURN_FOR_CORRECTION":
                # Creator fixes it within a few days and resubmits: new cycle from step 0.
                return_count += 1
                cycle += 1
                step_start = _next_business_moment(rng, step_end + timedelta(hours=rng.uniform(6, 72)))
                step_index = 0
                continue
            step_start = step_end
            current_step = step_index
            step_index += 1
        else:
            status, inst_status, completed = "APPROVED", "APPROVED", step_start

        conn.execute(
            "INSERT INTO Document (id, reference, title, description, categoryId, departmentId, createdById, supplierName, currency, amount, "
            "evidenceProvided, evidenceJustification, status, currentVersion, createdAt, updatedAt) "
            "VALUES (?, ?, ?, NULL, ?, ?, ?, ?, 'MAD', ?, ?, ?, ?, 1, ?, ?)",
            (doc_id, reference, title, cat["id"], dept, creator["id"], supplier, amount, json.dumps(provided),
             waive_evidence, status, ms(created), ms(completed or step_start)),
        )
        conn.execute(
            "INSERT INTO DocumentVersion (id, documentId, version, fileName, storageKey, mimeType, sizeBytes, sha256, note, uploadedById, createdAt) "
            "VALUES (?, ?, 1, ?, ?, 'application/pdf', ?, ?, 'Initial version', ?, ?)",
            (ver_id, doc_id, f"{reference}.pdf", storage_key, len(pdf), sha, creator["id"], ms(created)),
        )
        stage_path = [
            {"sequence": st["sequence"], "stages": [
                {"stageId": s["id"], "name": s["name"], "approverRole": s["approverRole"],
                 "departmentScope": s["departmentScope"], "departmentId": s["departmentId"],
                 "isRequired": bool(s["isRequired"]), "slaHours": s["slaHours"]} for s in st["stages"]]}
            for st in path
        ]
        inst_id = _id()
        conn.execute(
            "INSERT INTO WorkflowInstance (id, documentId, workflowId, status, stagePath, cycle, currentStep, amount, submittedAt, "
            "currentStepStartedAt, completedAt, returnCount, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (inst_id, doc_id, self.workflows[category]["id"], inst_status, json.dumps(stage_path), cycle, current_step, amount,
             ms(t_submit), ms(step_start), ms(completed) if completed else None, return_count, ms(t_submit),
             ms(completed or step_start)),
        )
        conn.executemany(
            "INSERT INTO Approval (id, instanceId, stageId, stageName, cycle, stepIndex, action, userId, userRole, userDepartmentId, "
            "delegatedFromId, documentVersionId, documentHash, comment, ip, createdAt) "
            "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, '10.0.0.12', ?)",
            [(a[0], inst_id, *a[1:]) for a in approvals],
        )
        self.doc_count += 1
        self.approval_count += len(approvals)
        return reference

    # ------------------------------------------------------------ population
    def _amount(self, category: str) -> int:
        p = PROFILES[category]
        while True:
            value = self.rng.lognormvariate(math.log(p["median"]), p["sigma"])
            if p["lo"] <= value <= p["hi"]:
                # Real invoices are rarely round; expense reports even less.
                return int(round(value))

    def population(self, start: datetime, end: datetime, per_month: int) -> None:
        rng = self.rng
        requesters = {
            "default": ["purchasing@flowcontrol.local", "purchasing2@flowcontrol.local",
                        "s.benali@flowcontrol.local", "m.kettani@flowcontrol.local", "i.sqalli@flowcontrol.local"],
        }
        weights = [5, 3, 3, 2, 1]
        cats = list(PROFILES)
        cat_weights = [PROFILES[c]["weight"] for c in cats]
        days = (end - start).days
        total = int(per_month * days / 30)
        stamps = sorted(start + timedelta(days=rng.uniform(0, days)) for _ in range(total))
        for when in stamps:
            created = _business_time(rng, when.astimezone(LOCAL_TZ).replace(hour=0, minute=0, second=0, microsecond=0)).astimezone(timezone.utc)
            if created > end:
                continue
            category = rng.choices(cats, cat_weights)[0]
            creator = rng.choices(requesters["default"], weights)[0]
            amount = self._amount(category)
            age_days = (end - created).days
            roll = rng.random()
            if age_days < 12:
                outcome = "OPEN" if roll < 0.7 else "APPROVE"
            else:
                outcome = "REJECT" if roll < 0.05 else "RETURN_THEN_APPROVE" if roll < 0.11 else "APPROVE"
            if category == "EXPENSE_REPORT":
                supplier, title = None, rng.choice(EXPENSE_TOPICS)
            elif category == "PURCHASE_ORDER":
                supplier, title = rng.choice(SUPPLIERS[category]), rng.choice(PO_TOPICS)
            elif category == "SUPPLIER_INVOICE":
                supplier, title = rng.choice(SUPPLIERS[category]), rng.choice(INVOICE_TOPICS)
            else:
                supplier, title = rng.choice(SUPPLIERS[category]), rng.choice(CONTRACT_TOPICS)
            self.create(category=category, amount=amount, creator_email=creator, created=created,
                        supplier=supplier, title=title, outcome=outcome)

    # ------------------------------------------------------------- anomalies
    def plant(self, end: datetime) -> None:
        rng = self.rng
        local_day = lambda days_ago: (end - timedelta(days=days_ago)).astimezone(LOCAL_TZ).replace(hour=0, minute=0, second=0, microsecond=0)
        at = lambda days_ago: _business_time(rng, local_day(days_ago)).astimezone(timezone.utc)

        # 1. Split purchases: one need cut into pieces that each stay under the
        #    10,000 MAD line where Financial Control joins the purchase workflow.
        for days_ago, parts, supplier, buyer in [(210, [9_640, 9_880, 9_410], "Sigma Bureautique", "purchasing2@flowcontrol.local"),
                                                 (95, [9_950, 9_720], "Rif Informatique", "m.kettani@flowcontrol.local")]:
            refs = []
            base = at(days_ago)
            for i, amount in enumerate(parts):
                refs.append(self.create(category="PURCHASE_ORDER", amount=amount, creator_email=buyer,
                                        created=base + timedelta(days=i * 2, minutes=rng.randint(0, 300)),
                                        supplier=supplier, title="Laptops for new hires"))
            self.plan.split_purchase_refs.append(refs)
        # Same trick one level up: two orders kept just under the 100,000 MAD
        # General Director threshold.
        base = at(150)
        refs = [self.create(category="PURCHASE_ORDER", amount=a, creator_email="purchasing@flowcontrol.local",
                            created=base + timedelta(days=i * 3), supplier="Nord Electrique SA", title="Server rack upgrade")
                for i, a in enumerate([97_800, 96_450])]
        self.plan.split_purchase_refs.append(refs)
        self.plan.just_below_refs.extend(refs)

        # 2. Duplicate payments: the same invoice keyed twice, weeks apart.
        for days_ago, amount, supplier in [(300, 48_720, "Sahara Logistique"), (60, 23_115, "Medina Facility Services")]:
            first = self.create(category="SUPPLIER_INVOICE", amount=amount, creator_email="purchasing@flowcontrol.local",
                                created=at(days_ago), supplier=supplier, title="Freight and customs")
            second = self.create(category="SUPPLIER_INVOICE", amount=amount, creator_email="purchasing2@flowcontrol.local",
                                 created=at(days_ago - 23), supplier=supplier, title="Freight and customs")
            self.plan.duplicate_payment_refs.append([first, second])

        # 3. More orders parked right below the thresholds.
        for days_ago, amount in [(330, 9_990), (250, 99_500), (170, 9_970), (40, 99_900)]:
            self.plan.just_below_refs.append(self.create(
                category="PURCHASE_ORDER", amount=amount, creator_email="purchasing2@flowcontrol.local",
                created=at(days_ago), supplier="Maghreb Office Supply", title="Office chairs"))

        # 4. Approvals at night or on a Sunday.
        for days_ago, hour, minute in [(280, 23, 41), (133, 2, 17), (77, 22, 5)]:
            created = at(days_ago)
            night = (created + timedelta(days=1)).astimezone(LOCAL_TZ).replace(hour=hour, minute=minute).astimezone(timezone.utc)
            self.plan.off_hours_refs.append(self.create(
                category="SUPPLIER_INVOICE", amount=self._amount("SUPPLIER_INVOICE"), creator_email="purchasing@flowcontrol.local",
                created=created, supplier="Ocean Securite", title="Security guards", force_times={0: night}))
        sunday = local_day(190)
        while sunday.weekday() != 6:
            sunday += timedelta(days=1)
        created = at(193)
        self.plan.off_hours_refs.append(self.create(
            category="PURCHASE_ORDER", amount=31_200, creator_email="s.benali@flowcontrol.local", created=created,
            supplier="Souss Equipements", title="Safety equipment",
            force_times={0: sunday.replace(hour=11, minute=12).astimezone(timezone.utc)}))

        # 5. Rubber stamping: a 380,000 MAD order goes through four steps in minutes.
        created = at(120)
        t0 = created + timedelta(minutes=30)
        self.plan.rubber_stamp_refs.append(self.create(
            category="PURCHASE_ORDER", amount=382_400, creator_email="purchasing@flowcontrol.local", created=created,
            supplier="Atlas Technologies SARL", title="Server rack upgrade",
            force_times={i: t0 + timedelta(minutes=3 + i * 2) for i in range(5)}))

        # 6. Amount outliers inside their category.
        self.plan.outlier_refs.append(self.create(
            category="EXPENSE_REPORT", amount=46_800, creator_email="i.sqalli@flowcontrol.local", created=at(88),
            supplier=None, title="Hotel Agadir supplier review"))

        # 7. Evidence waived on a large order.
        self.plan.waived_evidence_refs.append(self.create(
            category="PURCHASE_ORDER", amount=212_000, creator_email="purchasing@flowcontrol.local", created=at(64),
            supplier="Atlas Technologies SARL", title="Network switches",
            waive_evidence="Quotation to follow, supplier is the usual one."))

        # 8. The same supplier keyed under slightly different names.
        for canonical, variant, days_ago in [("Atlas Technologies SARL", "ATLAS TECHNOLOGIE S.A.R.L", 45),
                                             ("Medina Facility Services", "Medina Facilities Service", 140)]:
            self.create(category="SUPPLIER_INVOICE", amount=self._amount("SUPPLIER_INVOICE"),
                        creator_email="purchasing2@flowcontrol.local", created=at(days_ago), supplier=variant,
                        title="IT support hours")
            self.plan.near_duplicate_suppliers.append([canonical, variant])

        # 9. One buyer handles nearly all of one supplier's business.
        for i in range(9):
            self.create(category="PURCHASE_ORDER", amount=self._amount("PURCHASE_ORDER"),
                        creator_email="purchasing2@flowcontrol.local", created=at(320 - i * 31),
                        supplier="Bouregreg Fournitures", title="Archive boxes")
        self.plan.affinity["Bouregreg Fournitures"] = "purchasing2@flowcontrol.local"


def reset(conn: sqlite3.Connection, storage_dir: Path) -> int:
    """Remove everything the simulator created (documents cascade)."""
    removed = conn.execute("SELECT COUNT(*) FROM Document WHERE id LIKE 'sim_%'").fetchone()[0]
    conn.execute("DELETE FROM Approval WHERE id LIKE 'sim_%'")
    conn.execute("DELETE FROM WorkflowInstance WHERE id LIKE 'sim_%'")
    conn.execute("DELETE FROM DocumentVersion WHERE id LIKE 'sim_%'")
    conn.execute("DELETE FROM Document WHERE id LIKE 'sim_%'")
    if storage_dir.exists():
        for f in storage_dir.glob(PREFIX + "*.pdf"):
            f.unlink()
    return removed


def run(conn: sqlite3.Connection, *, seed: int = 2026, months: int = 18, per_month: int = 55,
        end: datetime | None = None, storage_dir: Path | None = None) -> Plan:
    storage_dir = storage_dir or (ROOT / "storage" / "documents")
    end = end or datetime.now(timezone.utc)
    start = end - timedelta(days=int(months * 30.4))
    with conn:
        if conn.execute("SELECT 1 FROM Document WHERE id LIKE 'sim_%' LIMIT 1").fetchone():
            raise SystemExit("Simulated history already present. Use --reset to replace it.")
        sim = Simulator(conn, seed, storage_dir)
        sim._ensure_extra_users(start)
        sim.population(start, end, per_month)
        sim.plant(end)
        admin = conn.execute("SELECT id, role FROM User WHERE role = 'SUPER_ADMIN' LIMIT 1").fetchone()
        audit_chain.append(
            conn,
            occurred_at_ms=ms(datetime.now(timezone.utc)),
            action="HISTORY_IMPORTED",
            actor_id=admin["id"] if admin else None,
            actor_role=admin["role"] if admin else None,
            entity_type="system",
            details={
                "approvals": sim.approval_count,
                "documents": sim.doc_count,
                "from": start.date().isoformat(),
                "generator": "analytics.simulate",
                "seed": seed,
                "to": end.date().isoformat(),
            },
        )
    return sim.plan
