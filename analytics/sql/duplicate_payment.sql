-- code: DUPLICATE_PAYMENT
-- severity: HIGH
-- title: Same supplier, same amount, twice within 90 days
-- why: An invoice entered twice (another requester, or re-keyed after a return) gets
--      paid twice. Exact matches on non-round amounts are rarely a coincidence.
WITH docs AS (
    SELECT id, reference, amount, createdAt, status,
           lower(trim(supplierName)) AS supplier_key, supplierName
    FROM Document
    WHERE supplierName IS NOT NULL AND status NOT IN ('DRAFT', 'CANCELLED', 'REJECTED')
)
SELECT b.id AS document_id,
       b.reference,
       b.amount,
       a.reference AS group_key,
       1.0 - (b.createdAt - a.createdAt) / (90.0 * 86400000) AS score,
       printf('Repeats %s: %s, %,d MAD, %d days later',
              a.reference, b.supplierName, b.amount, (b.createdAt - a.createdAt) / 86400000) AS message,
       json_object('firstReference', a.reference, 'firstStatus', a.status,
                   'daysApart', (b.createdAt - a.createdAt) / 86400000,
                   'supplier', b.supplierName) AS detail
FROM docs a
JOIN docs b ON b.supplier_key = a.supplier_key
           AND b.amount = a.amount
           AND b.id <> a.id
           AND b.createdAt > a.createdAt
           AND b.createdAt - a.createdAt <= 90 * 86400000
WHERE a.amount >= 1000
ORDER BY b.createdAt;
