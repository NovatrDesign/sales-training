CREATE TABLE "sections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"day_id" uuid NOT NULL,
	"order" integer NOT NULL,
	"title" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "activities" ADD COLUMN "section_id" uuid;--> statement-breakpoint
ALTER TABLE "sections" ADD CONSTRAINT "sections_day_id_days_id_fk" FOREIGN KEY ("day_id") REFERENCES "public"."days"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "sections_day_idx" ON "sections" USING btree ("day_id");--> statement-breakpoint
ALTER TABLE "activities" ADD CONSTRAINT "activities_section_id_sections_id_fk" FOREIGN KEY ("section_id") REFERENCES "public"."sections"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
-- Placeholder unit titles follow the program's unit name ("Untitled day" in a Module program → "Untitled module").
UPDATE "days" AS d SET "title" = 'Untitled ' || lower(p."unit_name")
FROM "program_versions" v, "programs" p
WHERE v.id = d.version_id AND p.id = v.program_id AND d.title ~* '^Untitled [a-z ]+$' AND d.title <> 'Untitled ' || lower(p."unit_name");
