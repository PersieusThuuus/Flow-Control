-- code: JUST_BELOW_THRESHOLD
-- severity: MEDIUM
-- title: Amount parked just under an approval threshold
-- why: Requests less than 2% under a line that adds an approver. One is noise; the run
--      summary compares how many requests sit just under each line with how many sit just over it.
WITH thresholds AS (
    SELECT w.categoryId, s.minAmount AS threshold, group_concat(s.name, ' + ') AS stage
    FROM WorkflowStage s
    JOIN Workflow w ON w.id = s.workflowId AND w.isActive = 1
    WHERE s.minAmount IS NOT NULL
    GROUP BY w.categoryId, s.minAmount
)
SELECT d.id AS document_id,
       d.reference,
       d.amount,
       printf('%d', t.threshold) AS group_key,
       1.0 - (t.threshold - d.amount) * 1.0 / (t.threshold * 0.02) AS score,
       printf('%,d MAD, %,d under the %,d MAD line that adds "%s"',
              d.amount, t.threshold - d.amount, t.threshold, t.stage) AS message,
       json_object('threshold', t.threshold, 'stage', t.stage, 'gap', t.threshold - d.amount) AS detail
FROM Document d
JOIN thresholds t ON t.categoryId = d.categoryId
WHERE d.status NOT IN ('DRAFT', 'CANCELLED')
  AND d.amount < t.threshold
  AND d.amount >= t.threshold * 0.98
ORDER BY t.threshold, d.amount DESC;
