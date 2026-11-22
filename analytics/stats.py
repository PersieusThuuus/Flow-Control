"""Tests that are awkward in SQL: Benford's law, robust outliers, fuzzy supplier names."""

from __future__ import annotations

import math
import re
import sqlite3
import unicodedata
from collections import Counter
from dataclasses import dataclass
from typing import Any

try:  # RapidFuzz is much faster and better at names; difflib keeps the module usable without it.
    from rapidfuzz import fuzz as _fuzz

    def similarity(a: str, b: str) -> float:
        return float(_fuzz.token_sort_ratio(a, b))
except ImportError:  # pragma: no cover
    from difflib import SequenceMatcher

    def similarity(a: str, b: str) -> float:
        return 100.0 * SequenceMatcher(None, " ".join(sorted(a.split())), " ".join(sorted(b.split()))).ratio()


@dataclass
class Hit:
    document_id: str | None
    reference: str | None
    amount: int | None
    group_key: str | None
    score: float
    message: str
    detail: dict[str, Any]


# --------------------------------------------------------------------- Benford

def benford_expected(digits: int) -> dict[int, float]:
    lo, hi = (1, 9) if digits == 1 else (10, 99)
    return {d: math.log10(1 + 1 / d) for d in range(lo, hi + 1)}


def leading(amount: int, digits: int) -> int | None:
    if amount < 10 ** (digits - 1):
        return None
    s = str(int(amount))
    return int(s[:digits])


# Nigrini, "Benford's Law" (2012), mean absolute deviation conformity ranges.
NIGRINI_MAD = {
    1: [(0.006, "close conformity"), (0.012, "acceptable conformity"), (0.015, "marginal conformity")],
    2: [(0.0012, "close conformity"), (0.0018, "acceptable conformity"), (0.0022, "marginal conformity")],
}


def conformity(mad: float, digits: int) -> str:
    for limit, label in NIGRINI_MAD[digits]:
        if mad <= limit:
            return label
    return "nonconformity"


def benford(amounts: list[int], digits: int) -> dict[str, Any]:
    expected = benford_expected(digits)
    counts = Counter(d for d in (leading(a, digits) for a in amounts) if d is not None)
    n = sum(counts.values())
    rows = []
    mad = 0.0
    chi2 = 0.0
    for d, p in expected.items():
        observed = counts.get(d, 0)
        ap = observed / n if n else 0.0
        # z-statistic with continuity correction (Nigrini eq. 6.2)
        z = 0.0
        if n:
            se = math.sqrt(p * (1 - p) / n)
            z = max(0.0, abs(ap - p) - 1 / (2 * n)) / se
        rows.append({"digit": d, "count": observed, "actual": ap, "expected": p, "z": z})
        mad += abs(ap - p)
        chi2 += (observed - n * p) ** 2 / (n * p) if n else 0.0
    mad = mad / len(expected) if expected else 0.0
    return {
        "digits": digits,
        "n": n,
        "mad": mad,
        "chi2": chi2,
        "dof": len(expected) - 1,
        "conformity": conformity(mad, digits) if n else "no data",
        "rows": rows,
    }


def benford_hits(conn: sqlite3.Connection) -> tuple[list[Hit], dict[str, Any]]:
    """Flag documents whose first two digits sit in a significantly over-used bin."""
    docs = conn.execute(
        "SELECT id, reference, amount FROM Document WHERE status NOT IN ('DRAFT','CANCELLED') AND amount >= 10"
    ).fetchall()
    amounts = [r["amount"] for r in docs]
    first = benford(amounts, 1)
    first_two = benford(amounts, 2)
    # z > 2.57 is the 1% level Nigrini uses; we only flag bins that are over-represented.
    suspicious = {r["digit"]: r for r in first_two["rows"] if r["z"] > 2.57 and r["actual"] > r["expected"]}
    hits = []
    for r in docs:
        d2 = leading(r["amount"], 2)
        if d2 in suspicious:
            bin_ = suspicious[d2]
            hits.append(Hit(
                r["id"], r["reference"], r["amount"], f"{d2}",
                min(1.0, bin_["z"] / 6),
                f"Starts with {d2}: that bin holds {bin_['count']} amounts where Benford predicts "
                f"{bin_['expected'] * first_two['n']:.1f} (z = {bin_['z']:.1f})",
                {"bin": d2, "z": round(bin_["z"], 2), "observed": bin_["count"],
                 "expected": round(bin_["expected"] * first_two["n"], 1)},
            ))
    return hits, {"firstDigit": first, "firstTwoDigits": first_two}


# ------------------------------------------------------------- robust outliers

def _median(values: list[float]) -> float:
    s = sorted(values)
    n = len(s)
    return s[n // 2] if n % 2 else (s[n // 2 - 1] + s[n // 2]) / 2


def outlier_hits(conn: sqlite3.Connection, threshold: float = 3.5) -> list[Hit]:
    """Iglewicz-Hoaglin modified z-score on log(amount), per category.

    Median and MAD are not dragged around by the outliers themselves, unlike
    mean and standard deviation, and the log makes the test fair across
    categories whose amounts differ by orders of magnitude.
    """
    rows = conn.execute(
        "SELECT d.id, d.reference, d.amount, c.name AS category FROM Document d "
        "JOIN DocumentCategory c ON c.id = d.categoryId "
        "WHERE d.status NOT IN ('DRAFT','CANCELLED') AND d.amount > 0"
    ).fetchall()
    by_cat: dict[str, list[sqlite3.Row]] = {}
    for r in rows:
        by_cat.setdefault(r["category"], []).append(r)
    hits = []
    for category, items in by_cat.items():
        if len(items) < 15:
            continue
        logs = [math.log(r["amount"]) for r in items]
        med = _median(logs)
        mad = _median([abs(x - med) for x in logs])
        if mad == 0:
            continue
        typical = round(math.exp(med))
        for r, x in zip(items, logs):
            z = 0.6745 * (x - med) / mad
            if z > threshold:
                hits.append(Hit(
                    r["id"], r["reference"], r["amount"], category, min(1.0, z / 8),
                    f"{r['amount']:,} MAD is {r['amount'] / typical:.0f}x the typical {category.lower()} "
                    f"({typical:,} MAD), modified z = {z:.1f}",
                    {"category": category, "typical": typical, "modifiedZ": round(z, 2), "population": len(items)},
                ))
    return hits


# ----------------------------------------------------- near-duplicate suppliers

LEGAL_FORMS = re.compile(r"\b(s\.?\s?a\.?\s?r\.?\s?l\.?|sarl|s\.?a\.?|sa|sas|ltd|llc|inc|cie|et\s+cie)\b\.?", re.I)


def normalize_supplier(name: str) -> str:
    text = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode()
    text = LEGAL_FORMS.sub(" ", text.lower())
    text = re.sub(r"[^a-z0-9 ]+", " ", text)
    return re.sub(r"\s+", " ", text).strip()


def supplier_hits(conn: sqlite3.Connection, min_score: float = 88.0) -> list[Hit]:
    rows = conn.execute(
        "SELECT supplierName AS name, COUNT(*) AS n, SUM(amount) AS total FROM Document "
        "WHERE supplierName IS NOT NULL GROUP BY supplierName"
    ).fetchall()
    names = [(r["name"], normalize_supplier(r["name"]), r["n"], r["total"]) for r in rows]
    hits = []
    for i in range(len(names)):
        for j in range(i + 1, len(names)):
            a, b = names[i], names[j]
            if not a[1] or not b[1]:
                continue
            score = 100.0 if a[1] == b[1] else similarity(a[1], b[1])
            if score >= min_score:
                major, minor = (a, b) if a[2] >= b[2] else (b, a)
                hits.append(Hit(
                    None, None, minor[3], major[0], score / 100,
                    f'"{minor[0]}" ({minor[2]} requests) looks like "{major[0]}" ({major[2]} requests), '
                    f"similarity {score:.0f}%",
                    {"supplier": major[0], "variant": minor[0], "similarity": round(score, 1),
                     "variantRequests": minor[2], "variantAmount": minor[3]},
                ))
    return hits


# ------------------------------------------------------------ threshold bands

def threshold_bands(conn: sqlite3.Connection, width: float = 0.10) -> list[dict[str, Any]]:
    """Requests just under vs just over each approval line.

    Amount distributions are smooth, so the 10% band under a threshold should
    hold about as many requests as the 10% band over it (slightly more, since
    the density falls with the amount). A large surplus under the line means
    people are steering amounts to avoid an approver.
    """
    rows = conn.execute(
        "SELECT c.name AS category, s.minAmount AS threshold, group_concat(s.name, ' + ') AS stage, "
        "  (SELECT COUNT(*) FROM Document d WHERE d.categoryId = w.categoryId AND d.status NOT IN ('DRAFT','CANCELLED') "
        "     AND d.amount >= s.minAmount * (1 - ?) AND d.amount < s.minAmount) AS below, "
        "  (SELECT COUNT(*) FROM Document d WHERE d.categoryId = w.categoryId AND d.status NOT IN ('DRAFT','CANCELLED') "
        "     AND d.amount >= s.minAmount AND d.amount < s.minAmount * (1 + ?)) AS above "
        "FROM WorkflowStage s JOIN Workflow w ON w.id = s.workflowId AND w.isActive = 1 "
        "JOIN DocumentCategory c ON c.id = w.categoryId "
        "WHERE s.minAmount IS NOT NULL GROUP BY w.categoryId, s.minAmount ORDER BY c.name, s.minAmount",
        (width, width),
    ).fetchall()
    out = []
    for r in rows:
        below, above = r["below"], r["above"]
        out.append({
            "category": r["category"], "threshold": r["threshold"], "stage": r["stage"],
            "below": below, "above": above,
            "ratio": round(below / above, 2) if above else None,
        })
    return out
