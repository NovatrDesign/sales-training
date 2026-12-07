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
import { openBatchesFor, traineePool } from "@/server/batch-form";
import { requireUser } from "@/server/session";
import { trainerCan } from "@/server/permissions";
import { trainerBatches } from "@/server/staff";
import { STATUS_LABEL, trainerTrainees, type TraineeStatus } from "@/server/trainees";

export const metadata: Metadata = { title: "Trainees" };

const BAR: Record<TraineeStatus, "brand" | "warning" | "success"> = { on_track: "brand", behind: "warning", retraining: "warning", inactive: "warning", completed: "success", upcoming: "brand" };

export default async function TraineesPage({ searchParams }: { searchParams: Promise<{ q?: string; batch?: string; status?: string }> }) {
  const user = await requireUser("trainer");
  const sp = await searchParams;
  const [all, batches, pool, open] = await Promise.all([trainerTrainees(user.id), trainerBatches(user.id), traineePool(user), openBatchesFor(user.id)]);
  const may = await trainerCan(user);
  const q = (sp.q ?? "").trim().toLowerCase();
  const rows = all
    .filter((r) => !q || r.name.toLowerCase().includes(q) || r.email.toLowerCase().includes(q))
    .filter((r) => !sp.batch || r.batchId === sp.batch)
    .filter((r) => !sp.status || r.traineeStatus === sp.status)
    .sort((a, b) => a.name.localeCompare(b.name));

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
            {may["batches.add_trainees"] && <AddPeopleButton pool={pool} batches={open.batches} enrolled={open.enrolled} />}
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
                <tr key={r.enrolmentId} className="hover:bg-inset">
                  <Td>
                    <Link href={`/train/trainees/${r.userId}`} className="flex items-center gap-3">
                      <Avatar name={r.name} src={r.photoUrl} size={32} />
                      <span>
                        <span className="block font-semibold text-brand-600 hover:underline">{r.name}</span>
                        <span className="block text-caption text-tertiary">{r.jobTitle ?? "Trainee"}</span>
                      </span>
                    </Link>
                  </Td>
                  <Td>{r.batchName}</Td>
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
                    <Link href={`/train/trainees/${r.userId}`} aria-label={`Open ${r.name}`} className="text-muted hover:text-brand-600">
                      <ChevronRight className="size-4" aria-hidden />
                    </Link>
                  </Td>
                </tr>
              ))}
            </Table>
          ) : (
            <EmptyState icon={Users} title={all.length ? "No trainees match" : "No trainees yet"} body={all.length ? "Clear the search or filters to see everyone." : "Trainees appear here once they're added to one of your batches."} />
          )}
        </div>
      </Card>
    </>
  );
}
