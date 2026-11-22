-- code: SPLIT_PURCHASE
-- severity: HIGH
-- title: Split purchases around an approval threshold
-- why: Same requester, same supplier, same category, two or more requests within 10 days,
--      each between 80% and 100% of a line that adds an approver, together above it.
--      The classic way to keep a purchase away from Financial Control or the Director.
WITH thresholds AS (
    SELECT w.categoryId, s.minAmount AS threshold, group_concat(s.name, ' + ') AS stage
    FROM WorkflowStage s
    JOIN Workflow w ON w.id = s.workflowId AND w.isActive = 1
    WHERE s.minAmount IS NOT NULL
    GROUP BY w.categoryId, s.minAmount
),
docs AS (
    SELECT id, reference, amount, createdAt, createdById, categoryId, supplierName
    FROM Document
    WHERE status NOT IN ('DRAFT', 'CANCELLED') AND supplierName IS NOT NULL
),
members AS (
    SELECT a.id AS anchor_id, a.reference AS anchor_ref, t.threshold, t.stage,
           b.id, b.reference, b.amount, b.supplierName
    FROM docs a
    JOIN thresholds t ON t.categoryId = a.categoryId
                     AND a.amount < t.threshold AND a.amount >= t.threshold * 0.8
    JOIN docs b ON b.categoryId = a.categoryId
               AND b.createdById = a.createdById
               AND lower(trim(b.supplierName)) = lower(trim(a.supplierName))
               AND b.amount < t.threshold AND b.amount >= t.threshold * 0.8
               AND b.createdAt BETWEEN a.createdAt AND a.createdAt + 10 * 86400000
),
clusters AS (
    SELECT anchor_id, threshold, COUNT(*) AS n, SUM(amount) AS total
    FROM members
    GROUP BY anchor_id, threshold
    HAVING COUNT(*) >= 2 AND SUM(amount) >= threshold
)
SELECT m.id AS document_id,
       m.reference,
       m.amount,
       MIN(m.anchor_ref) AS group_key,
       MAX(c.total * 1.0 / c.threshold) AS score,
       printf('%d requests to %s within 10 days, %,d MAD in total, each under the %,d MAD line (%s)',
              MAX(c.n), m.supplierName, MAX(c.total), m.threshold, m.stage) AS message,
       json_object('threshold', m.threshold, 'stage', m.stage, 'clusterSize', MAX(c.n),
                   'clusterTotal', MAX(c.total), 'supplier', m.supplierName) AS detail
FROM members m
JOIN clusters c ON c.anchor_id = m.anchor_id AND c.threshold = m.threshold
GROUP BY m.id, m.threshold
ORDER BY group_key, m.reference;
