import type { Metadata } from "next";
import Link from "next/link";
import { Star } from "lucide-react";
import { Stars } from "@/components/learn/items/rating";
import { FeedbackCard } from "@/components/staff/feedback-card";
import { Table, Td } from "@/components/staff/table";
import { Badge } from "@/components/ui/badge";
import { Card, EmptyState, PageHeader } from "@/components/ui/card";
import { cn } from "@/lib/cn";
import { HIDDEN_NOTE, MIN_RESPONDENTS, starsLabel } from "@/lib/ratings";
import { formatDay } from "@/lib/time";
import { programRatingDetail, programRatingOverview } from "@/server/program-ratings";
import { programIdsFor } from "@/server/programs";
import { requireStaff } from "@/server/session";

export const metadata: Metadata = { title: "Ratings" };

const isUuid = (v?: string) => !!v && /^[0-9a-f-]{36}$/i.test(v);
const TYPE: Record<string, string> = { lecture: "Video", reading: "Document", qa: "Live session" };

function Score({ value, n }: { value: number | null; n?: number }) {
  // answers exist, but too few people gave them to show the result
  if (value == null && n)
    return (
      <span className="text-caption text-tertiary">
        {HIDDEN_NOTE} ({n} rating{n === 1 ? "" : "s"})
      </span>
    );
  if (value == null) return <span className="text-tertiary">–</span>;
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <span className="font-semibold text-primary">{starsLabel(value)}</span>
      <Stars value={value} size={12} />
      {n != null && <span className="text-caption text-tertiary">({n})</span>}
    </span>
  );
}

/**
 * Ratings (trainers and admins): end-of-training feedback and item ratings, program by program.
 * Trainers see the programs they're on; admins see every program. Nothing says who rated.
 */
export default async function RatingsPage({ searchParams }: { searchParams: Promise<{ program?: string; batch?: string }> }) {
  const user = await requireStaff();
  const sp = await searchParams;
  const ids = await programIdsFor(user);
  const programs = await programRatingOverview(ids);
  const picked = isUuid(sp.program) ? programs.find((p) => p.id === sp.program) : undefined;

  if (!picked)
    return (
      <>
        <PageHeader title="Ratings" subtitle={`End-of-training feedback and the ratings trainees gave each program's videos, documents and live sessions. Always anonymous, so results show once ${MIN_RESPONDENTS} people have answered.`} />
        <Card title="Programs" titleId="programs" action={<span className="text-caption text-tertiary">Anonymous</span>}>
          {programs.length ? (
            <Table head={["Program", "Batches", "Feedback forms", "Overall", "Trainer", "Content", "Item ratings"]}>
              {programs.map((p) => (
                <tr key={p.id} className="hover:bg-inset">
                  <Td>
                    <Link href={`/train/ratings?program=${p.id}`} className="font-semibold text-primary hover:text-brand-600 hover:underline">
                      {p.name}
                    </Link>
                    {p.status !== "live" && (
                      <Badge tone="neutral" className="ml-2 capitalize">
                        {p.status}
                      </Badge>
                    )}
                  </Td>
                  <Td>{p.batches}</Td>
                  <Td>{p.feedback}</Td>
                  <Td>
                    <Score value={p.overall} />
                  </Td>
                  <Td>
                    <Score value={p.trainer} />
                  </Td>
                  <Td>
                    <Score value={p.content} />
                  </Td>
                  <Td>
                    <Score value={p.itemAverage} n={p.ratings || undefined} />
                  </Td>
                </tr>
              ))}
            </Table>
          ) : (
            <EmptyState icon={Star} sketch="peek" title="No programs yet" body="Ratings show here once trainees start rating a program you're on." />
          )}
        </Card>
      </>
    );

  const batchId = isUuid(sp.batch) ? sp.batch! : null;
  const d = await programRatingDetail(picked.id, batchId);
  const chosenBatch = d.batches.find((b) => b.id === batchId);
  // item ratings grouped by the unit they sit in (Module 01, Module 02…), each with its average
  const modules: { order: number; label: string; items: typeof d.items; average: number | null; count: number }[] = [];
  for (const it of d.items) {
    let m = modules.find((x) => x.order === it.moduleOrder);
    if (!m) modules.push((m = { order: it.moduleOrder, label: it.module, items: [], average: null, count: 0 }));
    m.items.push(it);
  }
  for (const m of modules) {
    m.count = m.items.reduce((n, it) => n + it.count, 0);
    // only from items that show their own average, or the hidden ones could be worked out from it
    const shown = m.items.filter((it) => it.average != null);
    const n = shown.reduce((k, it) => k + it.count, 0);
    m.average = n ? shown.reduce((k, it) => k + it.average! * it.count, 0) / n : null;
    if (n) m.count = n;
  }
  const pill = (href: string, label: string, on: boolean) => (
    <Link
      key={href}
      href={href}
      aria-current={on ? "page" : undefined}
      className={cn("rounded-full border px-3 py-1 text-body font-semibold", on ? "border-brand-500 bg-brand-25 text-brand-600" : "border-input text-strong hover:bg-inset")}
    >
      {label}
    </Link>
  );
  return (
    <>
      <PageHeader
        title={picked.name}
        breadcrumb={[{ label: "Ratings", href: "/train/ratings" }]}
        subtitle={chosenBatch ? `Ratings and feedback from ${chosenBatch.name}. Anonymous.` : "Ratings and feedback from every batch of this program. Anonymous."}
      />
      {d.batches.length > 1 && (
        <nav aria-label="Batch" className="flex flex-wrap gap-2">
          {pill(`/train/ratings?program=${picked.id}`, "All batches", !chosenBatch)}
          {d.batches.map((b) => pill(`/train/ratings?program=${picked.id}&batch=${b.id}`, b.name, chosenBatch?.id === b.id))}
        </nav>
      )}
      <div className="grid gap-6 lg:grid-cols-2">
        <FeedbackCard f={d.feedback} />
        <Card title="Item ratings" titleId="items" action={<span className="text-caption text-tertiary">By {d.unit.toLowerCase()}, lowest rated first</span>}>
          {modules.length ? (
            <div className="flex flex-col gap-5">
              {modules.map((m) => (
                <section key={m.order} aria-label={m.label}>
                  <h3 className="mb-2 flex flex-wrap items-center justify-between gap-2 border-b border-divider pb-2">
                    <span className="text-body-strong font-semibold text-primary">{m.label}</span>
                    <Score value={m.average} n={m.count} />
                  </h3>
                  <ul className="flex flex-col gap-3">
                    {m.items.map((it) => (
                      <li key={it.id} className="rounded-lg border border-subtle p-3.5">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <span className="min-w-0">
                            <span className="block text-micro font-medium text-tertiary">{TYPE[it.type] ?? it.type}</span>
                            <span className="block text-body font-semibold text-primary">{it.title}</span>
                          </span>
                          <Score value={it.average} n={it.count} />
                        </div>
                        {it.tags.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-1">
                            {it.tags.map(([t, n]) => (
                              <Badge key={t} tone="neutral">
                                {t} · {n}
                              </Badge>
                            ))}
                          </div>
                        )}
                        {it.comments.length > 0 && (
                          <details className="mt-2 group">
                            <summary className="cursor-pointer text-caption font-semibold text-brand-600 hover:underline">
                              {it.comments.length} comment{it.comments.length === 1 ? "" : "s"}
                            </summary>
                            <ul className="mt-2 flex flex-col gap-2">
                              {it.comments.map((c, i) => (
                                <li key={i} className="rounded-md bg-inset px-3 py-2 text-body text-body">
                                  “{c.text}”
                                  <span className="mt-1 flex items-center gap-2 text-caption text-tertiary">
                                    <Stars value={c.stars} size={11} /> {formatDay(c.at)}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          </details>
                        )}
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          ) : (
            <p className="text-body text-tertiary">No ratings yet. Trainees can rate a video or document once they finish it, and a live session once they&apos;ve attended.</p>
          )}
        </Card>
      </div>
    </>
  );
}
