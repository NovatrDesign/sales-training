CREATE TABLE "progress_snapshots" (
	"enrolment_id" uuid NOT NULL,
	"date" date NOT NULL,
	"percent" integer NOT NULL,
	"expected" integer NOT NULL,
	"score" integer,
	CONSTRAINT "progress_snapshots_enrolment_id_date_pk" PRIMARY KEY("enrolment_id","date")
);
--> statement-breakpoint
ALTER TABLE "progress_snapshots" ADD CONSTRAINT "progress_snapshots_enrolment_id_enrolments_id_fk" FOREIGN KEY ("enrolment_id") REFERENCES "public"."enrolments"("id") ON DELETE cascade ON UPDATE no action;