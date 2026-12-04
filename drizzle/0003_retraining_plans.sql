CREATE TYPE "public"."retraining_status" AS ENUM('active', 'completed', 'cancelled');--> statement-breakpoint
CREATE TABLE "retraining_items" (
	"plan_id" uuid NOT NULL,
	"activity_id" uuid NOT NULL,
	"order" integer NOT NULL,
	CONSTRAINT "retraining_items_plan_id_activity_id_pk" PRIMARY KEY("plan_id","activity_id")
);
--> statement-breakpoint
CREATE TABLE "retraining_plans" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"enrolment_id" uuid NOT NULL,
	"assessment_id" uuid,
	"reason" text,
	"due_date" date NOT NULL,
	"retake_pass_mark" integer,
	"note" text,
	"status" "retraining_status" DEFAULT 'active' NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone,
	"cancelled_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "retraining_items" ADD CONSTRAINT "retraining_items_plan_id_retraining_plans_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."retraining_plans"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "retraining_items" ADD CONSTRAINT "retraining_items_activity_id_activities_id_fk" FOREIGN KEY ("activity_id") REFERENCES "public"."activities"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "retraining_plans" ADD CONSTRAINT "retraining_plans_enrolment_id_enrolments_id_fk" FOREIGN KEY ("enrolment_id") REFERENCES "public"."enrolments"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "retraining_plans" ADD CONSTRAINT "retraining_plans_assessment_id_activities_id_fk" FOREIGN KEY ("assessment_id") REFERENCES "public"."activities"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "retraining_plans" ADD CONSTRAINT "retraining_plans_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "retraining_enrolment_idx" ON "retraining_plans" USING btree ("enrolment_id");