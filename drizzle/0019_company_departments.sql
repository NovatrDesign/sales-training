-- Novatr's departments (from the org chart). Names already present, in any letter case, are skipped,
-- so this is safe to run where some were added by hand. Each one added is logged in the audit log.
WITH wanted(name, ord) AS (VALUES
  ('CEO''s Office', 0),
  ('Engineering', 1),
  ('Operations', 2),
  ('Marketing', 3),
  ('Product Design', 4),
  ('Customer Success', 5),
  ('Product Management', 6),
  ('Mentor Ops', 7),
  ('People & Culture', 8),
  ('Course Ops', 9),
  ('CRM - Tech', 10),
  ('Frontend Engineering', 11),
  ('Brand Design', 12),
  ('Organic Marketing', 13),
  ('Analytics', 14),
  ('Program Development', 15),
  ('Quality and Training', 16),
  ('Backend Engineering', 17),
  ('Growth Marketing', 18),
  ('Learning Design', 19),
  ('Career Growth & Partnerships', 20),
  ('Admissions', 21),
  ('CGO Office', 22),
  ('Course Development', 23),
  ('CTO Office', 24),
  ('Visual Design', 25),
  ('Course Production', 26),
  ('Sales', 27),
  ('Sales Operations', 28),
  ('Course Coordination', 29),
  ('Video Design', 30),
  ('Infrastructure', 31),
  ('Procurement', 32),
  ('Brand Marketing', 33),
  ('Placements Ops', 34),
  ('Course Analytics', 35),
  ('Dev Ops', 36),
  ('IT Services', 37),
  ('Learner Ops', 38),
  ('Marketing Analytics', 39),
  ('Marketing Design', 40),
  ('Partnerships', 41),
  ('Research and Development', 42),
  ('Sales Analytics', 43),
  ('Software QA', 44),
  ('Talent Acquisition', 45),
  ('CRM', 46),
  ('Finance', 47)
),
added AS (
  INSERT INTO "departments" ("name")
  SELECT w.name FROM wanted w
  WHERE NOT EXISTS (SELECT 1 FROM "departments" d WHERE lower(d.name) = lower(w.name))
  ORDER BY w.ord
  RETURNING "id", "name"
)
INSERT INTO "audit_events" ("actor_id", "action", "target_type", "target_id", "after", "reason")
SELECT NULL, 'department.create', 'department', a.id::text, jsonb_build_object('name', a.name), 'Added from the company org chart'
FROM added a;
