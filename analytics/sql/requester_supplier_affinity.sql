-- code: REQUESTER_SUPPLIER_AFFINITY
-- severity: MEDIUM
-- title: One requester handles almost all of a supplier's business
-- why: When 80% or more of a supplier's requests (6 or more) come from the same person,
--      nobody else ever challenges that relationship. Worth a conflict-of-interest check.
WITH per_pair AS (
    SELECT lower(trim(supplierName)) AS supplier_key, MIN(supplierName) AS supplier,
           createdById, COUNT(*) AS n, SUM(amount) AS total
    FROM Document
    WHERE supplierName IS NOT NULL AND status NOT IN ('DRAFT', 'CANCELLED')
    GROUP BY supplier_key, createdById
),
per_supplier AS (
    SELECT supplier_key, SUM(n) AS n_all FROM per_pair GROUP BY supplier_key
)
SELECT NULL AS document_id,
       NULL AS reference,
       p.total AS amount,
       p.supplier AS group_key,
       p.n * 1.0 / s.n_all AS score,
       printf('%s: %d of %d requests (%,d MAD) raised by %s', p.supplier, p.n, s.n_all, p.total, u.name) AS message,
       json_object('supplier', p.supplier, 'requester', u.name, 'requests', p.n,
                   'allRequests', s.n_all, 'amount', p.total, 'share', round(p.n * 1.0 / s.n_all, 3)) AS detail
FROM per_pair p
JOIN per_supplier s ON s.supplier_key = p.supplier_key
JOIN User u ON u.id = p.createdById
WHERE s.n_all >= 6 AND p.n * 1.0 / s.n_all >= 0.8
ORDER BY score DESC;
