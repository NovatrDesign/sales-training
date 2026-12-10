import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { FeedbackFormEditor } from "@/components/staff/feedback-form-editor";
import { PageHeader } from "@/components/ui/card";
import { db, schema as s } from "@/db";
import { formOf } from "@/lib/feedback-form";
import { can } from "@/server/permissions";
import { programIdsFor } from "@/server/programs";
import { requireStaff } from "@/server/session";
import { redirectIfDeleted } from "@/server/deleted";

export const metadata: Metadata = { title: "Feedback form" };

/** A program's end-of-training feedback form: trainers on the program and admins edit it. */
export default async function FeedbackFormPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireStaff();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  if (!(await programIdsFor(user)).includes(id)) {
    await redirectIfDeleted("program", id);
    notFound();
  }
  const program = await db.query.programs.findFirst({ where: eq(s.programs.id, id) });
  if (!program) notFound();
  return (
    <>
      <PageHeader
        title="Feedback form"
        subtitle="Trainees answer this once their training ends. Answers are anonymous. Changes apply to anyone who hasn't answered yet; answers already sent keep the questions they were given."
        breadcrumb={[
          { label: "Programs", href: "/train/programs" },
          { label: program.name, href: `/train/programs/${id}` },
        ]}
      />
      <div className="max-w-[820px]">
        <FeedbackFormEditor programId={id} initial={formOf(program.feedbackQuestions)} isDefault={!program.feedbackQuestions?.length} locked={
            program.status === "archived"
              ? "This program is archived, so its feedback form can't be changed."
              : !(await can(user, "programs.edit"))
                ? "An admin has turned off program editing for trainers, so you can see this form but not change it."
                : null
          } />
      </div>
    </>
  );
}
