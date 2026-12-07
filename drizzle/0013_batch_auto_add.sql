ALTER TABLE "batches" ADD COLUMN "auto_add" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "batches" ADD COLUMN "auto_add_department_id" uuid;--> statement-breakpoint
ALTER TABLE "batches" ADD CONSTRAINT "batches_auto_add_department_id_departments_id_fk" FOREIGN KEY ("auto_add_department_id") REFERENCES "public"."departments"("id") ON DELETE no action ON UPDATE no action;