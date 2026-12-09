ALTER TABLE "training_feedback" ALTER COLUMN "overall" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "training_feedback" ALTER COLUMN "trainer" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "training_feedback" ALTER COLUMN "content" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "programs" ADD COLUMN "feedback_questions" jsonb;--> statement-breakpoint
ALTER TABLE "training_feedback" ADD COLUMN "answers" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "training_feedback" ADD COLUMN "questions" jsonb;--> statement-breakpoint
UPDATE "training_feedback" SET "answers" = jsonb_strip_nulls(jsonb_build_object('overall', "overall", 'trainer', "trainer", 'content', "content", 'improve', "improve")) WHERE "answers" = '{}'::jsonb;
