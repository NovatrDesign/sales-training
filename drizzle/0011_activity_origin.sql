ALTER TABLE "activities" ADD COLUMN "origin_id" uuid;--> statement-breakpoint
-- Existing copies: link each item to the earliest item of the same program, type and title.
UPDATE "activities" AS a SET "origin_id" = sub.first_id
FROM (
  SELECT a2.id, first_value(a2.id) OVER (PARTITION BY v.program_id, a2.type, a2.title ORDER BY v.version_no, a2."order") AS first_id
  FROM "activities" a2
  JOIN "days" d ON d.id = a2.day_id
  JOIN "program_versions" v ON v.id = d.version_id
) AS sub
WHERE sub.id = a.id AND sub.first_id <> a.id;
