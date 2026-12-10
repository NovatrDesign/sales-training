import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { FolderKanban, Plus } from "lucide-react";
import type { Tone } from "@/components/ui/badge";
import { ProgramCard } from "@/components/staff/program-card";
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
          {cards.map((c) => (
            <ProgramCard
              key={c.program.id}
              name={c.program.name}
              href={`/train/programs/${c.program.id}`}
              status={STATUS[c.program.status] ?? STATUS.draft!}
              flag={c.review === "waiting" ? { label: "Waiting for approval", tone: "info" } : c.review === "sent_back" ? { label: "Sent back", tone: "error" } : c.hasDraft && c.program.status === "live" ? { label: "Unpublished changes", tone: "warning" } : null}
              meta={[c.departments.join(", "), c.weeks > 1 && n(c.weeks, "week"), unitCount(c.days, c.program.unitName), c.items === 1 ? "1 activity" : `${c.items} activities`, c.program.freeAccess && "Self paced"]}
              batches={c.batches}
              trainees={c.trainees}
              actions={
                <>
                  <LinkButton href={`/train/programs/${c.program.id}`} variant="secondary">
                    Edit
                  </LinkButton>
                  <LinkButton href={`/train/programs/${c.program.id}/preview`} variant="secondary">
                    Preview
                  </LinkButton>
                  {may["programs.create"] && <DeleteProgramButton programId={c.program.id} name={c.program.name} />}
                </>
              }
            />
          ))}
        </ul>
      ) : (
        <div className="rounded-xl border border-subtle bg-surface">
          <EmptyState icon={FolderKanban} title="No programs yet" body="Programs you're listed on, or that your batches follow, show here." action={may["programs.create"] ? <LinkButton href="/train/programs/new">New program</LinkButton> : undefined} />
        </div>
      )}
    </>
  );
}
