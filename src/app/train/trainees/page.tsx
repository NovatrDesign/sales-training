import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight, Download, Users } from "lucide-react";
import { AddPeopleButton } from "@/components/staff/batch-forms";
import { ListFilters } from "@/components/staff/list-filters";
import { Table, Td } from "@/components/staff/table";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { Card, EmptyState, PageHeader } from "@/components/ui/card";
import { ProgressBar } from "@/components/ui/progress";
import { emailConfigured } from "@/server/email";
import { openBatchesFor, traineePool } from "@/server/batch-form";
import { requireUser } from "@/server/session";
import { trainerCan } from "@/server/permissions";
import { trainerBatches } from "@/server/staff";
import { mainEnrolment, STATUS_LABEL, trainerTrainees, type TraineeStatus } from "@/server/trainees";

export const metadata: Metadata = { title: "Trainees" };

const BAR: Record<TraineeStatus, "brand" | "warning" | "success"> = { on_track: "brand", behind: "warning", retraining: "warning", inactive: "warning", completed: "success", upcoming: "brand" };

export default async function TraineesPage({ searchParams }: { searchParams: Promise<{ q?: string; batch?: string; status?: string }> }) {
  const user = await requireUser("trainer");
  const sp = await searchParams;
  const [all, batches, pool, open] = await Promise.all([trainerTrainees(user.id), trainerBatches(user.id), traineePool(user), openBatchesFor(user.id)]);
  const may = await trainerCan(user);
  const q = (sp.q ?? "").trim().toLowerCase();
  const matching = all
    .filter((r) => !q || r.name.toLowerCase().includes(q) || r.email.toLowerCase().includes(q))
    .filter((r) => !sp.batch || r.batchId === sp.batch)
    .filter((r) => !sp.status || r.traineeStatus === sp.status);
  // one row per person: their running (or latest) batch among those that match, and how many others they're in
  const byPerson = new Map<string, typeof matching>();
  for (const r of matching) byPerson.set(r.userId, [...(byPerson.get(r.userId) ?? []), r]);
  const batchCount = new Map<string, number>();
  for (const r of all) batchCount.set(r.userId, (batchCount.get(r.userId) ?? 0) + 1);
  const rows = [...byPerson.values()].map((rs) => ({ ...mainEnrolment(rs), others: (batchCount.get(rs[0]!.userId) ?? 1) - 1 })).sort((a, b) => a.name.localeCompare(b.name));

  return (
    <>
      <PageHeader
        title="Trainees"
        subtitle="Everyone in your batches, their progress and their training. Open a name for the full picture."
        actions={
          <>
            <a href="/train/trainees/export" className={buttonClass("secondary")} download>
              <Download className="size-4" aria-hidden />
              Export
            </a>
            {may["batches.add_trainees"] && <AddPeopleButton emailOn={emailConfigured()} pool={pool} batches={open.batches} enrolled={open.enrolled} />}
          </>
        }
      />
      <Card padding={0}>
        <div className="p-5">
          <ListFilters
            searchLabel="Search trainees"
            selects={[
              { key: "batch", label: "All batches", options: batches.map((b) => ({ value: b.id, label: b.name })) },
              { key: "status", label: "All statuses", options: (Object.keys(STATUS_LABEL) as TraineeStatus[]).map((k) => ({ value: k, label: STATUS_LABEL[k].label })) },
            ]}
          />
        </div>
        <div className="px-6 pb-2">
          {rows.length ? (
            <Table head={["Trainee", "Training", "Progress", "Score", "Status", ""]}>
              {rows.map((r) => (
                <tr key={r.userId} className="hover:bg-inset">
                  <Td>
                    <Link href={`/train/trainees/${r.userId}?e=${r.enrolmentId}`} className="flex items-center gap-3">
                      <Avatar name={r.name} src={r.photoUrl} size={32} />
                      <span>
                        <span className="block font-semibold text-brand-600 hover:underline">{r.name}</span>
                        <span className="block text-caption text-tertiary">{r.jobTitle ?? "Trainee"}</span>
                        {/* the Status column is off screen on phones */}
                        <Badge tone={STATUS_LABEL[r.traineeStatus].tone} dot className="mt-1 md:hidden">
                          {STATUS_LABEL[r.traineeStatus].label}
                        </Badge>
                      </span>
                    </Link>
                  </Td>
                  <Td>
                    <span className="block">{r.batchName}</span>
                    {r.others > 0 && <span className="block text-caption text-tertiary">+ {r.others} more batch{r.others === 1 ? "" : "es"}</span>}
                  </Td>
                  <Td className="min-w-[150px]">
                    <div className="flex items-center gap-2.5">
                      <ProgressBar value={r.percent} tone={BAR[r.traineeStatus]} className="w-24" label={`${r.name} progress`} />
                      <span className="font-semibold text-secondary">{r.percent}%</span>
                    </div>
                  </Td>
                  <Td className="font-semibold text-primary">{r.score ?? "–"}</Td>
                  <Td>
                    <Badge tone={STATUS_LABEL[r.traineeStatus].tone} dot>
                      {STATUS_LABEL[r.traineeStatus].label}
                    </Badge>
                  </Td>
                  <Td>
                    <Link href={`/train/trainees/${r.userId}?e=${r.enrolmentId}`} aria-label={`Open ${r.name}`} className="text-muted hover:text-brand-600">
                      <ChevronRight className="size-4" aria-hidden />
                    </Link>
                  </Td>
                </tr>
              ))}
            </Table>
          ) : (
            <EmptyState icon={Users} sketch={all.length ? undefined : "peek"} title={all.length ? "No trainees match" : "No trainees yet"} body={all.length ? "Clear the search or filters to see everyone." : "Trainees appear here once they're added to one of your batches."} />
          )}
        </div>
      </Card>
    </>
  );
}
