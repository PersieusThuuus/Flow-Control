-- code: FAST_APPROVAL
-- severity: HIGH
-- title: Large request approved in minutes
-- why: Request of 50,000 MAD or more where a stage was decided less than ten minutes
--      after the previous step closed. Nobody reads a quotation that fast.
WITH timed AS (
    SELECT a.id, a.createdAt, u.name AS approver, i.documentId,
           COALESCE(
               (SELECT MAX(p.createdAt) FROM Approval p
                 WHERE p.instanceId = a.instanceId AND p.createdAt <= a.createdAt AND p.id <> a.id
                   AND (p.cycle < a.cycle OR p.stepIndex < a.stepIndex)),
               i.submittedAt) AS step_start
    FROM Approval a
    JOIN WorkflowInstance i ON i.id = a.instanceId
    JOIN User u ON u.id = a.userId
    WHERE a.action = 'APPROVE' AND i.amount >= 50000
)
SELECT d.id AS document_id,
       d.reference,
       d.amount,
       d.reference AS group_key,
       1.0 - MIN(t.createdAt - t.step_start) / 600000.0 AS score,
       printf('%d stage(s) approved less than 10 minutes after the previous step, fastest in %d min',
              COUNT(*), MIN(t.createdAt - t.step_start) / 60000) AS message,
       json_object('fastStages', COUNT(*),
                   'fastestMinutes', MIN(t.createdAt - t.step_start) / 60000,
                   'approvers', group_concat(DISTINCT t.approver)) AS detail
FROM timed t
JOIN Document d ON d.id = t.documentId
WHERE t.createdAt - t.step_start < 600000
GROUP BY d.id
ORDER BY score DESC;
