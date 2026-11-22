-- code: OFF_HOURS_APPROVAL
-- severity: MEDIUM
-- title: Decision taken at night or on a weekend
-- why: Decisions between 21:00 and 07:00 or on Saturday/Sunday (Casablanca time) are
--      unusual for back-office staff and a common sign of shared credentials.
WITH decisions AS (
    SELECT a.id, a.createdAt, a.stageName, a.action, u.name AS approver, i.documentId,
           a.createdAt / 1000 + 3600 AS local_epoch
    FROM Approval a
    JOIN User u ON u.id = a.userId
    JOIN WorkflowInstance i ON i.id = a.instanceId
    WHERE a.action IN ('APPROVE', 'REJECT', 'RETURN_FOR_CORRECTION')
)
SELECT d.id AS document_id,
       d.reference,
       d.amount,
       x.approver AS group_key,
       CASE WHEN strftime('%w', x.local_epoch, 'unixepoch') IN ('0', '6') THEN 0.7 ELSE 1.0 END AS score,
       printf('%s (%s) decided on %s at %s', x.approver, x.stageName,
              CASE strftime('%w', x.local_epoch, 'unixepoch')
                   WHEN '0' THEN 'a Sunday' WHEN '6' THEN 'a Saturday'
                   ELSE strftime('%Y-%m-%d', x.local_epoch, 'unixepoch') END,
              strftime('%H:%M', x.local_epoch, 'unixepoch')) AS message,
       json_object('approver', x.approver, 'stage', x.stageName, 'action', x.action,
                   'localTime', strftime('%Y-%m-%d %H:%M', x.local_epoch, 'unixepoch')) AS detail
FROM decisions x
JOIN Document d ON d.id = x.documentId
WHERE CAST(strftime('%H', x.local_epoch, 'unixepoch') AS INTEGER) >= 21
   OR CAST(strftime('%H', x.local_epoch, 'unixepoch') AS INTEGER) < 7
   OR strftime('%w', x.local_epoch, 'unixepoch') IN ('0', '6')
ORDER BY x.createdAt;
