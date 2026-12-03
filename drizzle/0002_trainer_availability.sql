ALTER TABLE "users" ADD COLUMN "taking_queries" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "out_of_office_until" date;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "reply_within_hours" integer DEFAULT 24 NOT NULL;