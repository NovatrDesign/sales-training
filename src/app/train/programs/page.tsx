import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { BookOpen, FolderKanban, Plus } from "lucide-react";
import { Badge, type Tone } from "@/components/ui/badge";
import { LinkButton } from "@/components/ui/button";
import { EmptyState, PageHeader } from "@/components/ui/card";
import { DeleteProgramButton } from "@/components/staff/delete-program";
import { unitCount } from "@/lib/units";
import { trainerPrograms } from "@/server/programs";
import { requireStaff } from "@/server/session";
import { trainerCan } from "@/server/permissions";

export const metadata: Metadata = { title: "Programs" };

const STATUS: Record<string, { label: string; tone: Tone }> = {
  live: { label: "Published", tone: "success" },
  draft: { label: "Draft", tone: "warning" },
  unpublished: { label: "Unpublished", tone: "neutral" },
};

export default async function ProgramsPage() {
  const user = await requireStaff();
  if (user.role === "admin") redirect("/admin/programs");
  const [cards, may] = await Promise.all([trainerPrograms(user.id), trainerCan(user)]);
  const n = (v: number, one: string) => `${v} ${one}${v === 1 ? "" : "s"}`;
  return (
    <>
      <PageHeader
        title="Programs"
        subtitle="Add, edit and modify the programs you train."
        actions={
          may["programs.create"] ? (
            <LinkButton href="/train/programs/new" icon={<Plus className="size-4" aria-hidden />}>
              New program
            </LinkButton>
          ) : undefined
        }
      />
      {cards.length ? (
        <ul className="grid gap-[26px] md:grid-cols-2 xl:grid-cols-3">
          {cards.map((c) => {
            const st = STATUS[c.program.status] ?? STATUS.draft!;
            return (
              <li key={c.program.id} className="flex flex-col rounded-xl border border-subtle bg-surface p-5">
                <div className="flex items-start justify-between gap-3">
                  <span className="inline-flex size-10 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
                    <BookOpen className="size-5" aria-hidden />
                  </span>
                  <span className="flex flex-wrap justify-end gap-1.5">
                    {c.review === "waiting" ? (
                      <Badge tone="info">Waiting for approval</Badge>
                    ) : c.review === "sent_back" ? (
                      <Badge tone="error">Sent back</Badge>
                    ) : (
                      c.hasDraft && c.program.status === "live" && <Badge tone="warning">Unpublished changes</Badge>
                    )}
                    <Badge tone={st.tone}>{st.label}</Badge>
                  </span>
                </div>
                <h2 className="mt-4 text-title-md font-semibold text-primary">{c.program.name}</h2>
                <p className="mt-1.5 text-body text-tertiary">
                  {[c.departments.join(", "), c.weeks > 1 ? n(c.weeks, "week") : null, unitCount(c.days, c.program.unitName), c.items === 1 ? "1 activity" : `${c.items} activities`, c.program.freeAccess ? "Self paced" : null].filter(Boolean).join(" · ")}
                </p>
                <p className="mt-3 flex gap-5 text-body font-semibold text-strong">
                  <span>{n(c.batches, "batch").replace("batchs", "batches")}</span>
                  <span>{n(c.trainees, "trainee")}</span>
                </p>
                <div className="mt-5 flex gap-3">
                  <LinkButton href={`/train/programs/${c.program.id}`} variant="secondary">
                    Edit
                  </LinkButton>
                  <LinkButton href={`/train/programs/${c.program.id}/preview`} variant="secondary">
                    Preview
                  </LinkButton>
                  {may["programs.create"] && (c.program.status === "draft" || c.program.status === "unpublished") && c.batches === 0 && <DeleteProgramButton programId={c.program.id} name={c.program.name} />}
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="rounded-xl border border-subtle bg-surface">
          <EmptyState icon={FolderKanban} title="No programs yet" body="Programs you're listed on, or that your batches follow, show here." action={may["programs.create"] ? <LinkButton href="/train/programs/new">New program</LinkButton> : undefined} />
        </div>
      )}
    </>
  );
}
