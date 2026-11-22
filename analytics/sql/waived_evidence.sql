-- code: WAIVED_EVIDENCE
-- severity: MEDIUM
-- title: Mandatory evidence waived
-- why: The requester wrote a justification instead of attaching a required document.
--      Acceptable now and then, but every waiver deserves a look, the large ones first.
SELECT d.id AS document_id,
       d.reference,
       d.amount,
       c.name AS group_key,
       MIN(1.0, d.amount / 200000.0) AS score,
       printf('%s of %,d MAD accepted with: "%s"', c.name, d.amount,
              substr(d.evidenceJustification, 1, 80)) AS message,
       json_object('category', c.name, 'justification', d.evidenceJustification,
                   'required', json(c.requiredEvidence), 'provided', json(d.evidenceProvided),
                   'status', d.status) AS detail
FROM Document d
JOIN DocumentCategory c ON c.id = d.categoryId
WHERE d.evidenceJustification IS NOT NULL AND trim(d.evidenceJustification) <> ''
  AND d.status NOT IN ('DRAFT', 'CANCELLED')
ORDER BY d.amount DESC;
