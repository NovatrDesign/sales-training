import type { Metadata } from "next";
import Link from "next/link";
import { Building2, Download, FolderKanban, MessageSquare, ScrollText, TrendingUp, Users } from "lucide-react";
import { Table, Td } from "@/components/staff/table";
import { Avatar } from "@/components/ui/avatar";
import { Badge, type Tone } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { Card, CardLink, EmptyState, PageHeader, StatCard } from "@/components/ui/card";
import { ProgressBar } from "@/components/ui/progress";
import { formatMonth, formatRelative, istNowParts } from "@/lib/time";
import { requireUser } from "@/server/session";
import { adminDashboard, describeAudit } from "@/server/staff";

export const metadata: Metadata = { title: "Learning overview" };

const STATUS: Record<string, { label: string; tone: Tone }> = {
  live: { label: "Live", tone: "success" },
  draft: { label: "Draft", tone: "neutral" },
  unpublished: { label: "Unpublished", tone: "warning" },
  archived: { label: "Archived", tone: "neutral" },
};

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export default async function AdminDashboard() {
  await requireUser("admin");
  const d = await adminDashboard();
  const now = new Date();
  const { year, month0 } = istNowParts(now);
  const gap = d.avgCompletion != null && d.avgExpected != null ? d.avgCompletion - d.avgExpected : null;

  return (
    <>
      <PageHeader
        title="Learning overview"
        subtitle={`All departments · ${formatMonth(year, month0)}`}
        actions={
          <a href="/admin/reports/download" className={buttonClass("secondary")} download>
            <Download className="size-4" aria-hidden />
            Download report
          </a>
        }
      />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Active learners" value={d.activeLearners} icon={Users} sub={`across ${plural(d.departmentsWithLearners, "department")}`} href="/admin/users" />
        <StatCard label="Live programs" value={d.livePrograms} icon={FolderKanban} sub={`${d.allEmployeePrograms} for all employees`} href="/admin/programs" />
        <StatCard
          label="Avg completion"
          value={d.avgCompletion != null ? `${d.avgCompletion}%` : "–"}
          icon={TrendingUp}
          sub={
            gap == null ? (
              "no running batches"
            ) : (
              <span className={gap >= 0 ? "text-success" : "text-warning"}>{gap >= 0 ? `On pace (expected ${d.avgExpected}%)` : `${-gap} points under expected`}</span>
            )
          }
        />
        <StatCard
          label="Open queries"
          value={d.openQueries}
          icon={MessageSquare}
          sub={d.oldOpenQueries ? <span className="text-error">{d.oldOpenQueries} over 48 h</span> : d.openQueries ? "all under 48 h" : "nothing waiting"}
        />
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-[26px] lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex min-w-0 flex-col gap-[26px]">
          <Card title="Departments" titleId="departments" action={<CardLink href="/admin/departments">Manage</CardLink>}>
            {d.departments.length ? (
              <Table head={["Department", "Learners", "Programs", "Completion", "At risk"]}>
                {d.departments.map((r) => (
                  <tr key={r.id}>
                    <Td>
                      <Link href={`/admin/departments/${r.id}`} className="font-semibold text-primary hover:text-brand-600 hover:underline">
                        {r.name}
                      </Link>
                    </Td>
                    <Td>{r.learners}</Td>
                    <Td>{r.programs}</Td>
                    <Td className="min-w-[160px]">
                      {r.completion == null ? (
                        <span className="text-tertiary">No running batch</span>
                      ) : (
                        <div className="flex items-center gap-2.5">
                          <ProgressBar value={r.completion} tone={r.completion >= 70 ? "success" : "brand"} label={`${r.name} completion`} className="w-24" />
                          <span className="font-semibold text-secondary">{r.completion}%</span>
                        </div>
                      )}
                    </Td>
                    <Td>{r.atRisk ? <Badge tone="error">{r.atRisk}</Badge> : <span className="text-tertiary">0</span>}</Td>
                  </tr>
                ))}
              </Table>
            ) : (
              <EmptyState icon={Building2} title="No departments yet" body="Add departments to group learners and target programs." className="py-6" />
            )}
          </Card>

          <Card title="Programs" titleId="programs" action={<CardLink href="/admin/programs">All programs</CardLink>}>
            {d.programs.length ? (
              <Table head={["Program", "Audience", "Trainer", "Status"]}>
                {d.programs.map((p) => (
                  <tr key={p.id}>
                    <Td>
                      <Link href={`/admin/programs/${p.id}`} className="font-semibold text-primary hover:text-brand-600 hover:underline">
                        {p.name}
                      </Link>
                    </Td>
                    <Td>{p.audience}</Td>
                    <Td>{p.trainer}</Td>
                    <Td>
                      <Badge tone={STATUS[p.status]!.tone} dot>
                        {STATUS[p.status]!.label}
                      </Badge>
                    </Td>
                  </tr>
                ))}
              </Table>
            ) : (
              <EmptyState icon={FolderKanban} title="No programs yet" body="Programs you create show here." className="py-6" />
            )}
          </Card>
        </div>

        <Card title="Recent activity" titleId="activity" action={<CardLink href="/admin/audit">Audit log</CardLink>} className="self-start">
          {d.activity.length ? (
            <ul className="flex flex-col gap-4">
              {d.activity.map((a) => (
                <li key={a.id} className="flex gap-3">
                  <Avatar name={a.actor} size={32} />
                  <div className="min-w-0">
                    <p className="text-body text-secondary">
                      <span className="font-semibold text-primary">{a.actor}</span> {describeAudit(a.action, a.targetType)}
                    </p>
                    {a.reason && <p className="truncate text-caption text-tertiary">{a.reason}</p>}
                    <p className="text-caption text-muted">{formatRelative(a.createdAt, now)}</p>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState icon={ScrollText} title="No activity yet" body="Publishing, role changes and imports are logged here." className="py-4" />
          )}
        </Card>
      </div>
    </>
  );
}
