"""Each irregularity the simulator plants must come out of the matching control test."""

from __future__ import annotations

from analytics import controls


def _refs(findings, code):
    return {f.reference for f in findings if f.test == code}


def test_every_test_has_metadata():
    tests = controls.all_tests()
    codes = [t.code for t in tests]
    assert len(codes) == len(set(codes))
    for t in tests:
        assert t.severity in {"HIGH", "MEDIUM", "LOW"}
        assert t.title and t.why


def test_split_purchases_are_found(simulated):
    conn, plan = simulated
    findings, _ = controls.run(conn)
    found = _refs(findings, "SPLIT_PURCHASE")
    for cluster in plan.split_purchase_refs:
        assert set(cluster) <= found, cluster


def test_duplicate_payments_are_found(simulated):
    conn, plan = simulated
    findings, _ = controls.run(conn)
    found = _refs(findings, "DUPLICATE_PAYMENT")
    for first, second in plan.duplicate_payment_refs:
        assert second in found


def test_off_hours_and_fast_approvals_are_found(simulated):
    conn, plan = simulated
    findings, _ = controls.run(conn)
    assert set(plan.off_hours_refs) <= _refs(findings, "OFF_HOURS_APPROVAL")
    assert set(plan.rubber_stamp_refs) <= _refs(findings, "FAST_APPROVAL")


def test_outlier_waiver_and_affinity_are_found(simulated):
    conn, plan = simulated
    findings, _ = controls.run(conn)
    assert set(plan.outlier_refs) <= _refs(findings, "AMOUNT_OUTLIER")
    assert set(plan.waived_evidence_refs) <= _refs(findings, "WAIVED_EVIDENCE")
    affinity = [f for f in findings if f.test == "REQUESTER_SUPPLIER_AFFINITY"]
    assert any(f.group_key in plan.affinity for f in affinity)


def test_supplier_spelling_variants_are_found(simulated):
    conn, plan = simulated
    findings, _ = controls.run(conn)
    pairs = {(f.detail["supplier"], f.detail["variant"]) for f in findings if f.test == "SUPPLIER_NEAR_DUPLICATE"}
    for canonical, variant in plan.near_duplicate_suppliers:
        assert (canonical, variant) in pairs


def test_false_positive_rate_stays_low(simulated):
    """The high-severity tests should mostly return what was planted, not noise."""
    conn, plan = simulated
    findings, _ = controls.run(conn)
    planted_split = {r for c in plan.split_purchase_refs for r in c}
    extra_split = _refs(findings, "SPLIT_PURCHASE") - planted_split
    assert len(extra_split) <= 6
    planted_dup = {pair[1] for pair in plan.duplicate_payment_refs}
    assert len(_refs(findings, "DUPLICATE_PAYMENT") - planted_dup) <= 2


def test_threshold_band_shows_the_planted_surplus(simulated):
    conn, _ = simulated
    _, summary = controls.run(conn)
    po_10k = next(b for b in summary["thresholdBands"]
                  if b["category"] == "Purchase Order" and b["threshold"] == 10_000)
    assert po_10k["below"] > po_10k["above"]


def test_save_writes_run_and_findings(simulated):
    conn, _ = simulated
    findings, summary = controls.run(conn)
    run_id = controls.save(conn, findings, summary, 1, 2, None)
    stored = conn.execute("SELECT COUNT(*) FROM AnalyticsFinding WHERE runId = ?", (run_id,)).fetchone()[0]
    assert stored == len(findings)
