import type { Metadata } from "next";
import Link from "next/link";
import { and, countDistinct, eq, isNotNull, min } from "drizzle-orm";
import { KeyRound, Pencil } from "lucide-react";
import { Table, Td } from "@/components/staff/table";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { LinkButton } from "@/components/ui/button";
import { Card, PageHeader, StatCard } from "@/components/ui/card";
import { db, schema as s } from "@/db";
import { formatDay, istYmd } from "@/lib/time";
import { trainerPrograms } from "@/server/programs";
import { trainerRating, trainerRatingsByModule } from "@/server/ratings";
import { unitLabel } from "@/lib/units";
import { starsLabel } from "@/lib/ratings";
import { Stars } from "@/components/learn/items/rating";
import { fullName, requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Trainer profile" };

/** Trainer profile (Figma 1244:7525). */
export default async function TrainerProfile() {
  const user = await requireUser("trainer");
  const [dept, programs, trained, answered, rating, byModule] = await Promise.all([
    user.departmentId ? db.query.departments.findFirst({ where: eq(s.departments.id, user.departmentId) }) : null,
    trainerPrograms(user.id),
    db
      .select({ n: countDistinct(s.enrolments.userId), since: min(s.batches.startDate) })
      .from(s.batchTrainers)
      .innerJoin(s.batches, eq(s.batches.id, s.batchTrainers.batchId))
      .leftJoin(s.enrolments, eq(s.enrolments.batchId, s.batches.id))
      .where(eq(s.batchTrainers.userId, user.id)),
    db.$count(s.queries, and(eq(s.queries.ownerId, user.id), isNotNull(s.queries.answeredAt))),
    trainerRating(user.id),
    trainerRatingsByModule(user.id),
  ]);
  const published = programs.filter((p) => p.program.status === "live").length;
  const today = istYmd(new Date());
  const away = !user.takingQueries || (user.outOfOfficeUntil && user.outOfOfficeUntil >= today);
  const reply = user.replyWithinHours >= 24 ? `${Math.round(user.replyWithinHours / 24)} working day${user.replyWithinHours >= 48 ? "s" : ""}` : `${user.replyWithinHours} working hours`;
  const rows: [string, React.ReactNode][] = [
    ["Department", dept?.name ?? "Not set"],
    ["Email", user.email],
    ["Phone", user.phone ?? "Not set"],
    ["Trainer since", formatDay(user.createdAt)],
  ];

  return (
    <>
      <PageHeader
        title="Trainer profile"
        subtitle="Basic information about you as a trainer."
        actions={
          <LinkButton href="/train/profile/edit" variant="secondary" icon={<Pencil className="size-4" aria-hidden />}>
            Edit profile
          </LinkButton>
        }
      />
      <div className="grid gap-[26px] lg:grid-cols-[340px_minmax(0,1fr)]">
        <Card className="self-start">
          <div className="flex flex-col items-center text-center">
            <Avatar name={fullName(user)} src={user.photoUrl} size={72} />
            <p className="mt-3 text-title-lg font-bold text-primary">{fullName(user)}</p>
            <p className="text-body text-tertiary">{user.jobTitle || "Trainer"}</p>
            <Badge tone={away ? "warning" : "success"} className="mt-3">
              {away ? (user.outOfOfficeUntil && user.outOfOfficeUntil >= today ? `Away until ${formatDay(new Date(`${user.outOfOfficeUntil}T12:00:00+05:30`))}` : "Not taking new queries") : `Replies within ${reply}`}
            </Badge>
          </div>
          <dl className="mt-6 flex flex-col gap-3.5 border-t border-divider pt-5 text-body">
            {rows.map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4">
                <dt className="text-tertiary">{k}</dt>
                <dd className="min-w-0 break-words text-right font-medium text-strong">{v}</dd>
              </div>
            ))}
            <div>
              <dt className="text-tertiary">Expertise</dt>
              <dd className="mt-2 flex flex-wrap gap-1.5">
                {user.topics.length ? (
                  user.topics.map((t) => (
                    <Badge key={t} tone="brand">
                      {t}
                    </Badge>
                  ))
                ) : (
                  <Link href="/train/profile/edit" className="text-body font-medium text-brand-600 hover:underline">
                    Add topics you answer
                  </Link>
                )}
              </dd>
            </div>
          </dl>
        </Card>

        <div className="flex min-w-0 flex-col gap-[26px]">
          <div className="grid grid-cols-2 gap-[26px] xl:grid-cols-4">
            <StatCard label="Programs" value={programs.length} sub={`${published} published`} href="/train/programs" />
            <StatCard label="Trainees trained" value={trained[0]?.n ?? 0} sub={trained[0]?.since ? `since ${trained[0].since.slice(0, 4)}` : "no batches yet"} href="/train/trainees" />
            <StatCard label="Queries answered" value={answered} sub={`aim: within ${reply}`} href="/train/queries" />
            <StatCard
              label="Average rating"
              value={rating.average != null ? <span className="flex flex-wrap items-center gap-x-2 gap-y-1">{starsLabel(rating.average)} <Stars value={rating.average} size={16} /></span> : "–"}
              sub={rating.count ? `from ${rating.count} rating${rating.count === 1 ? "" : "s"} · anonymous` : "no ratings yet"}
              href="#ratings"
            />
          </div>

          <Card title="Programs you train" titleId="programs">
            {programs.length ? (
              <Table head={["Program", "Batches", "Trainees", "Status"]}>
                {programs.map((p) => (
                  <tr key={p.program.id}>
                    <Td className="font-semibold text-primary">
                      <Link href={`/train/programs/${p.program.id}`} className="hover:text-brand-600 hover:underline">
                        {p.program.name}
                      </Link>
                    </Td>
                    <Td>{p.batches}</Td>
                    <Td>{p.trainees}</Td>
                    <Td>
                      <Badge tone={p.program.status === "live" ? "success" : "warning"}>{p.program.status === "live" ? "Published" : "Draft"}</Badge>
                    </Td>
                  </tr>
                ))}
              </Table>
            ) : (
              <p className="text-body text-tertiary">Programs you&apos;re listed on, or that your batches follow, show here.</p>
            )}
          </Card>

          <Card title="Your ratings by module" titleId="ratings" action={<span className="text-caption text-tertiary">Anonymous</span>}>
            {byModule.length ? (
              <div className="flex flex-col gap-6">
                {byModule.map((p) => (
                  <section key={p.programId} aria-labelledby={`r-${p.programId}`}>
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h3 id={`r-${p.programId}`} className="text-body font-semibold text-primary">
                        {p.programName}
                      </h3>
                      {p.feedback.average != null && (
                        <span className="flex items-center gap-1.5 text-caption text-secondary">
                          Trainer score in end-of-training feedback: <span className="font-semibold text-primary">{starsLabel(p.feedback.average)}</span>
                          <Stars value={p.feedback.average} size={12} /> ({p.feedback.count})
                        </span>
                      )}
                    </div>
                    {p.modules.length ? (
                      <ul className="mt-2 flex flex-col divide-y divide-subtle rounded-lg border border-subtle">
                        {p.modules.map((m) => (
                          <li key={m.order} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3.5 py-2.5 text-body">
                            <span className="min-w-0 flex-1">
                              <span className="font-medium text-strong">{unitLabel(p.unitName, m.order)}</span>
                              <span className="text-tertiary"> · {m.title}</span>
                            </span>
                            <span className="flex items-center gap-2">
                              <span className="font-semibold text-primary">{starsLabel(m.average)}</span>
                              <Stars value={m.average} size={14} />
                              <span className="w-20 text-right text-caption text-tertiary">
                                {m.count} rating{m.count === 1 ? "" : "s"}
                              </span>
                            </span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="mt-1 text-caption text-tertiary">No lecture or session ratings yet.</p>
                    )}
                  </section>
                ))}
              </div>
            ) : (
              <p className="text-body text-tertiary">When trainees rate the lectures and sessions in your batches, the averages for each module show here. Ratings never show who gave them.</p>
            )}
          </Card>

          <Card title="About" titleId="about">
            {user.bio ? (
              <p className="whitespace-pre-line text-body-strong font-normal text-body">{user.bio}</p>
            ) : (
              <p className="text-body text-tertiary">
                No bio yet.{" "}
                <Link href="/train/profile/edit" className="font-semibold text-brand-600 hover:underline">
                  Add one
                </Link>{" "}
                so trainees know who is answering their queries.
              </p>
            )}
          </Card>

          <Card title="Password" titleId="password">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <p className="max-w-md text-body text-secondary">
                {user.passwordHash ? "Change your password with a reset link sent to your work email." : "You sign in with Google. You can also set a password for email sign-in."}
              </p>
              <LinkButton href="/login/forgot" variant="secondary" icon={<KeyRound className="size-4" aria-hidden />}>
                {user.passwordHash ? "Send reset link" : "Set a password"}
              </LinkButton>
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}
