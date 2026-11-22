from __future__ import annotations

import math
import random

import pytest

from analytics import audit_chain, stats


def test_benford_probabilities_sum_to_one():
    assert math.isclose(sum(stats.benford_expected(1).values()), 1.0)
    assert math.isclose(sum(stats.benford_expected(2).values()), 1.0)


def test_lognormal_amounts_conform_and_uniform_ones_do_not():
    rng = random.Random(1)
    natural = [int(rng.lognormvariate(9, 1.6)) for _ in range(5000)]
    assert stats.benford(natural, 1)["conformity"] in {"close conformity", "acceptable conformity"}
    invented = [rng.randint(1000, 9999) for _ in range(5000)]
    assert stats.benford(invented, 1)["conformity"] == "nonconformity"


def test_leading_digits():
    assert stats.leading(9_640, 1) == 9
    assert stats.leading(9_640, 2) == 96
    assert stats.leading(7, 2) is None


@pytest.mark.parametrize("raw, expected", [
    ("ATLAS TECHNOLOGIE S.A.R.L", "atlas technologie"),
    ("Atlas Technologies SARL", "atlas technologies"),
    ("Société Générale S.A.", "societe generale"),
])
def test_supplier_normalization(raw, expected):
    assert stats.normalize_supplier(raw) == expected


def test_hash_matches_the_typescript_implementation():
    # First event written by prisma/seed.ts through src/server/audit.ts.
    digest = audit_chain.compute_hash(
        1, "GENESIS", 1792588544417, "cmwp059jj000av674mgf4rm8g", "USER_CREATED", "user",
        "cmwp059jj000av674mgf4rm8g",
        '{"email":"admin@flowcontrol.local","name":"Sarah Bennani","role":"SUPER_ADMIN"}',
    )
    assert digest == "28a43240176ce235915e872634dfc73748d12aa15ae35bc00491bda67935d309"


def test_chain_detects_an_edited_row(empty_db):
    conn = empty_db
    with conn:
        for i in range(5):
            audit_chain.append(conn, occurred_at_ms=1_700_000_000_000 + i, action="LOGIN_SUCCESS",
                               actor_id="usr_admin", details={"i": i})
    assert audit_chain.verify(conn).valid
    with conn:
        conn.execute("UPDATE AuditEvent SET details = '{\"i\":99}' WHERE seq = 3")
    report = audit_chain.verify(conn)
    assert not report.valid
    assert report.issues[0]["seq"] == 3


def test_chain_detects_a_deleted_row(empty_db):
    conn = empty_db
    with conn:
        for i in range(4):
            audit_chain.append(conn, occurred_at_ms=1_700_000_000_000 + i, action="LOGOUT")
        conn.execute("DELETE FROM AuditEvent WHERE seq = 2")
    report = audit_chain.verify(conn)
    assert {i["seq"] for i in report.issues} == {3}
