import type { Metadata } from "next";
import Link from "next/link";
import { and, countDistinct, eq, isNotNull, min } from "drizzle-orm";
import { Pencil } from "lucide-react";
import { Table, Td } from "@/components/staff/table";
import { SketchSetting } from "@/components/sketch/sketch-setting";
import { sketchOn } from "@/server/sketch";
import { PasswordCard } from "@/components/account/password-card";
import { ProfileCard } from "@/components/account/profile-card";
import { profileData } from "@/server/profile";
import { Badge } from "@/components/ui/badge";
import { LinkButton } from "@/components/ui/button";
import { Card, PageHeader, StatCard } from "@/components/ui/card";
import { db, schema as s } from "@/db";
import { trainerPrograms } from "@/server/programs";
import { trainerRating, trainerRatingsByModule } from "@/server/ratings";
import { unitLabel } from "@/lib/units";
import { HIDDEN_NOTE, starsLabel } from "@/lib/ratings";
import { Stars } from "@/components/learn/items/rating";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Profile" };

/** Trainer profile (Figma 1244:7525). */
export default async function TrainerProfile() {
  const user = await requireUser("trainer");
  const [profile, programs, trained, answered, rating, byModule] = await Promise.all([
    profileData(user),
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
  return (
    <>
      <PageHeader
        title="Profile"
        subtitle="Your work details and the programs you train."
        actions={
          <LinkButton href="/train/profile/edit" variant="secondary" icon={<Pencil className="size-4" aria-hidden />}>
            Edit profile
          </LinkButton>
        }
      />
      <div className="grid gap-[26px] lg:grid-cols-[360px_minmax(0,1fr)]">
        <ProfileCard user={user} department={profile.department} />

        <div className="flex min-w-0 flex-col gap-[26px]">
          <div className="grid grid-cols-2 gap-[26px] xl:grid-cols-4">
            <StatCard label="Programs" value={programs.length} sub={`${published} published`} href="/train/programs" />
            <StatCard label="Trainees trained" value={trained[0]?.n ?? 0} sub={trained[0]?.since ? `since ${trained[0].since.slice(0, 4)}` : "no batches yet"} href="/train/trainees" />
            <StatCard label="Queries answered" value={answered} sub="replied to" href="/train/queries" />
            <StatCard
              label="Average rating"
              value={rating.average != null ? <span className="flex flex-wrap items-center gap-x-2 gap-y-1">{starsLabel(rating.average)} <Stars value={rating.average} size={16} /></span> : "–"}
              sub={rating.count && rating.average == null ? HIDDEN_NOTE.toLowerCase() : rating.count ? `from ${rating.count} rating${rating.count === 1 ? "" : "s"} · anonymous` : "no ratings yet"}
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
                              {m.average != null ? (
                                <>
                                  <span className="font-semibold text-primary">{starsLabel(m.average)}</span>
                                  <Stars value={m.average} size={14} />
                                </>
                              ) : (
                                <span className="text-caption text-tertiary">{HIDDEN_NOTE}</span>
                              )}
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

          <SketchSetting userId={user.id} on={await sketchOn(user.id)} />
          <PasswordCard hasPassword={!!user.passwordHash} />
        </div>
      </div>
    </>
  );
}
