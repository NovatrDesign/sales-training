import type { Metadata } from "next";
import Link from "next/link";
import { and, eq, inArray } from "drizzle-orm";
import { Bell, KeyRound, Pencil } from "lucide-react";
import { Table, Td } from "@/components/staff/table";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { LinkButton } from "@/components/ui/button";
import { Card, PageHeader, StatCard } from "@/components/ui/card";
import { db, schema as s } from "@/db";
import { average } from "@/lib/scoring";
import { formatDay, istYmd } from "@/lib/time";
import { getTraineeEnrolments, loadProgramState } from "@/server/learning";
import { fullName, requireUser } from "@/server/session";
import { ratingsGiven } from "@/server/ratings";
import { Stars } from "@/components/learn/items/rating";
import { STATUS_LABEL, type TraineeStatus } from "@/server/trainees";

export const metadata: Metadata = { title: "Profile" };

/** Trainee profile (Figma 1244:3836). */
export default async function TraineeProfile() {
  const user = await requireUser("trainee");
  const { enrolments, active } = await getTraineeEnrolments(user.id);
  const ids = enrolments.map((e) => e.enrolmentId);
  const [dept, manager, rows, states, asked, given] = await Promise.all([
    user.departmentId ? db.query.departments.findFirst({ where: eq(s.departments.id, user.departmentId) }) : null,
    user.managerId ? db.query.users.findFirst({ where: eq(s.users.id, user.managerId) }) : null,
    ids.length ? db.query.enrolments.findMany({ where: and(eq(s.enrolments.userId, user.id), inArray(s.enrolments.id, ids)) }) : [],
    Promise.all(enrolments.map((e) => loadProgramState(e.enrolmentId, user.id))),
    ids.length ? db.$count(s.queries, inArray(s.queries.enrolmentId, ids)) : 0,
    ratingsGiven(user.id),
  ]);
  const today = istYmd(new Date());
  const taken = enrolments.map((e, i) => {
    const row = rows.find((r) => r.id === e.enrolmentId)!;
    const st = states[i];
    const status: TraineeStatus = row.status === "completed" ? "completed" : e.startDate > today ? "upcoming" : row.status;
    return { ...e, status, score: st?.scores.overall ?? null, completedAt: row.completedAt };
  });
  const done = taken.filter((t) => t.status === "completed").length;
  const avg = average(taken.map((t) => t.score).filter((x): x is number => x != null));

  const details: [string, string][] = [
    ["Department", dept?.name ?? "Not set"],
    ["Email", user.email],
    ["Manager", manager ? fullName(manager) : "Not set"],
    ["Phone", user.phone ?? "Not set"],
    ["Location", user.location ?? "Not set"],
    ["Joined", formatDay(user.createdAt)],
    ["Current batch", active ? active.batchName : "None"],
  ];

  return (
    <>
      <PageHeader
        title="Profile"
        subtitle="Your details and the training you have taken."
        actions={
          <>
            <LinkButton href="/learn/profile/notifications" variant="secondary" icon={<Bell className="size-4" aria-hidden />}>
              Notifications
            </LinkButton>
            <LinkButton href="/learn/profile/edit" variant="secondary" icon={<Pencil className="size-4" aria-hidden />}>
              Edit profile
            </LinkButton>
          </>
        }
      />
      <div className="grid gap-[26px] lg:grid-cols-[360px_minmax(0,1fr)]">
        <Card className="self-start">
          <div className="flex items-center gap-3.5">
            <Avatar name={fullName(user)} src={user.photoUrl} size={72} />
            <div className="min-w-0">
              <p className="text-title-lg font-bold text-primary">{fullName(user)}</p>
              <p className="text-body text-tertiary">{user.jobTitle || "Trainee"}</p>
            </div>
          </div>
          <dl className="mt-5 flex flex-col gap-3.5 text-body">
            {details.map(([k, v]) => (
              <div key={k} className="grid grid-cols-[110px_minmax(0,1fr)] gap-3">
                <dt className="text-tertiary">{k}</dt>
                <dd className="break-words font-medium text-strong">{v}</dd>
              </div>
            ))}
          </dl>
          {user.bio && <p className="mt-5 whitespace-pre-line border-t border-divider pt-4 text-body text-secondary">{user.bio}</p>}
        </Card>

        <div className="flex min-w-0 flex-col gap-[26px]">
          <div className="grid grid-cols-2 gap-[26px] xl:grid-cols-4">
            <StatCard label="Programs" value={taken.length} sub={`${done} completed`} />
            <StatCard label="Average score" value={avg == null ? "–" : `${avg}%`} sub="across your programs" href="/learn/performance" />
            <StatCard label="Queries asked" value={asked} sub="to your trainers" href="/learn/queries" />
            <StatCard label="Ratings given" value={given.length} sub="anonymous to trainers" />
          </div>
          <Card title="Training taken" titleId="training">
            {taken.length ? (
              <Table head={["Program", "Batch", "Status", "Score", "Completed"]}>
                {taken.map((t) => {
                  const b = STATUS_LABEL[t.status];
                  return (
                    <tr key={t.enrolmentId}>
                      <Td className="font-semibold text-primary">{t.programName}</Td>
                      <Td>{t.freeAccess ? "All employees" : t.batchName}</Td>
                      <Td>
                        <Badge tone={b.tone}>{b.label}</Badge>
                      </Td>
                      <Td>{t.score == null ? "–" : t.score}</Td>
                      <Td>{t.completedAt ? formatDay(t.completedAt) : "–"}</Td>
                    </tr>
                  );
                })}
              </Table>
            ) : (
              <p className="text-body text-tertiary">You haven&apos;t been added to a program yet.</p>
            )}
          </Card>
          <Card title="Your ratings" titleId="ratings" action={<span className="text-caption text-tertiary">Trainers never see who gave them</span>}>
            {given.length ? (
              <ul className="flex flex-col divide-y divide-divider">
                {given.map((g) => (
                  <li key={g.id} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 py-3 first:pt-0 last:pb-0">
                    <span className="min-w-0">
                      <Link href={`/learn/item/${g.activityId}`} className="text-body font-semibold text-primary hover:text-brand-600 hover:underline">
                        {g.title}
                      </Link>
                      <span className="block text-caption text-tertiary">
                        {[g.type === "qa" ? "Live session" : "Lecture", g.tags.join(", "), formatDay(g.updatedAt)].filter(Boolean).join(" · ")}
                      </span>
                      {g.comment && <span className="mt-1 block text-body text-secondary">“{g.comment}”</span>}
                    </span>
                    <Stars value={g.stars} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-body text-tertiary">Rate a lecture or live session from its page once you&apos;ve finished it.</p>
            )}
          </Card>
          <Card title="Password" titleId="password">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <p className="max-w-md text-body text-secondary">{user.passwordHash ? "Change your password with a reset link sent to your work email." : "You sign in with Google. You can also set a password for email sign-in."}</p>
              <LinkButton href="/login/forgot" variant="secondary" icon={<KeyRound className="size-4" aria-hidden />}>
                {user.passwordHash ? "Send reset link" : "Set a password"}
              </LinkButton>
            </div>
          </Card>
          <p className="text-caption text-tertiary">
            Something wrong in your work details? <Link href="/learn/queries" className="font-semibold text-brand-600 hover:underline">Raise a query</Link> or ask your L&amp;D admin.
          </p>
        </div>
      </div>
    </>
  );
}
