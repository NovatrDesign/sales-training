ALTER TABLE "program_versions" ADD COLUMN "submitted_by" uuid;--> statement-breakpoint
ALTER TABLE "program_versions" ADD COLUMN "submitted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "program_versions" ADD COLUMN "reviewed_by" uuid;--> statement-breakpoint
ALTER TABLE "program_versions" ADD COLUMN "reviewed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "program_versions" ADD COLUMN "review_note" text;--> statement-breakpoint
ALTER TABLE "program_versions" ADD CONSTRAINT "program_versions_submitted_by_users_id_fk" FOREIGN KEY ("submitted_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "program_versions" ADD CONSTRAINT "program_versions_reviewed_by_users_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;