ALTER TABLE "programs" ADD COLUMN "unit_name" text DEFAULT 'Day' NOT NULL;--> statement-breakpoint
ALTER TABLE "programs" ADD COLUMN "open_rule" text DEFAULT 'daily' NOT NULL;