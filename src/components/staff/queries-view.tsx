import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, desc, eq, inArray, isNull, lt, ne, or } from "drizzle-orm";
import { ArrowLeft, MessageSquare, Paperclip } from "lucide-react";
import { MarkAnsweredButton, QueryComposer, ReassignButton } from "@/components/staff/query-reply";
import { Avatar } from "@/components/ui/avatar";
import { Badge, CategoryTag, type Tone } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/card";
import { Tabs } from "@/components/ui/tabs";
import { db, schema as s } from "@/db";
import { categoryOf, TYPE_LABEL } from "@/lib/categories";
import { cn } from "@/lib/cn";
import { unitLabel } from "@/lib/units";
import { formatDateTime, formatRelative } from "@/lib/time";
import { loadProgramState } from "@/server/learning";
import { trainerBatchIds } from "@/server/reviews";
import { fullName } from "@/server/session";
import { adminIds } from "@/server/notify";
import { getOrgSettings } from "@/server/org-settings";

export type Filter = "open" | "answered" | "all";
const HOUR = 3_600_000;

/** "3 min", "2 h", "1 d" — the age chip on each query. */
function age(from: Date, now: Date) {
  const ms = Math.max(0, now.getTime() - from.getTime());
  if (ms < HOUR) return `${Math.max(1, Math.floor(ms / 60_000))} min`;
  const h = Math.floor(ms / HOUR);
  return h < 24 ? `${h} h` : `${Math.floor(h / 24)} d`;
}

const itemLabel = (a: { type: (typeof s.activities.$inferSelect)["type"]; typeIndex: number }) => `${TYPE_LABEL[a.type === "reading" ? "lecture" : a.type]} ${a.typeIndex}`;

/**
 * Queries inbox and thread (PRD 6.3). Trainers see queries they own and those from their batches;
 * admins see the admin queue: queries no trainer could take, and ones handed to an admin.
 */
export async function QueriesView({ user, portal, selectedId, filter }: { user: typeof s.users.$inferSelect; portal: "trainer" | "admin"; selectedId?: string; filter: Filter }) {
  const root = portal === "admin" ? "/admin/queries" : "/train/queries";
  const now = new Date();
  const targetMs = Math.max(1, user.replyWithinHours) * HOUR;

  // trainer: every query they own, plus any from their batches. admin: the admin queue
  const batchIds = portal === "trainer" ? await trainerBatchIds(user.id) : [];
  const admins = portal === "admin" ? await adminIds() : [];
  // admin queue also gets trainers' queries left unanswered past the escalation setting
  const escalateHours = portal === "admin" ? (await getOrgSettings()).escalateAfterHours : 0;
  const escalateBefore = escalateHours ? new Date(now.getTime() - escalateHours * HOUR) : null;
  const scope =
    portal === "admin"
      ? or(
          isNull(s.queries.ownerId),
          admins.length ? inArray(s.queries.ownerId, admins) : undefined,
          escalateBefore ? and(inArray(s.queries.status, ["open", "reassigned"]), lt(s.queries.createdAt, escalateBefore)) : undefined,
        )
      : or(eq(s.queries.ownerId, user.id), batchIds.length ? inArray(s.enrolments.batchId, batchIds) : undefined);
  const rows = await db
    .select({ q: s.queries, first: s.users.firstName, last: s.users.lastName, batchName: s.batches.name, traineeId: s.users.id })
    .from(s.queries)
    .innerJoin(s.enrolments, eq(s.enrolments.id, s.queries.enrolmentId))
    .innerJoin(s.users, eq(s.users.id, s.enrolments.userId))
    .innerJoin(s.batches, eq(s.batches.id, s.enrolments.batchId))
    .where(scope)
    .orderBy(desc(s.queries.updatedAt));
  // admins may open any query, e.g. an escalated one after replying takes it out of the queue
  if (portal === "admin" && selectedId && /^[0-9a-f-]{36}$/i.test(selectedId) && !rows.some((r) => r.q.id === selectedId)) {
    const one = await db
      .select({ q: s.queries, first: s.users.firstName, last: s.users.lastName, batchName: s.batches.name, traineeId: s.users.id })
      .from(s.queries)
      .innerJoin(s.enrolments, eq(s.enrolments.id, s.queries.enrolmentId))
      .innerJoin(s.users, eq(s.users.id, s.enrolments.userId))
      .innerJoin(s.batches, eq(s.batches.id, s.enrolments.batchId))
      .where(eq(s.queries.id, selectedId));
    rows.push(...one);
  }

  const isOpen = (q: typeof s.queries.$inferSelect) => q.status === "open" || q.status === "reassigned";
  // escalated: still with a trainer (not unowned, not an admin's)
  const escalatedIds = portal === "admin" ? [...new Set(rows.map((r) => r.q.ownerId).filter((id): id is string => !!id && !admins.includes(id)))] : [];
  const escalatedOwners = escalatedIds.length ? await db.query.users.findMany({ where: inArray(s.users.id, escalatedIds), columns: { id: true, firstName: true, lastName: true } }) : [];
  const escalatedTo = (q: typeof s.queries.$inferSelect) => {
    const o = q.ownerId ? escalatedOwners.find((u) => u.id === q.ownerId) : undefined;
    return o ? fullName(o) : null;
  };
  const overdue = (q: typeof s.queries.$inferSelect) => isOpen(q) && now.getTime() - q.createdAt.getTime() > targetMs;
  const open = rows.filter((r) => isOpen(r.q)).sort((a, b) => a.q.createdAt.getTime() - b.q.createdAt.getTime());
  const answered = rows.filter((r) => !isOpen(r.q));
  const list = filter === "open" ? open : filter === "answered" ? answered : rows;
  const selected = selectedId ? rows.find((r) => r.q.id === selectedId) : (list[0] ?? undefined);
  if (selectedId && !selected) notFound();

  const qs = filter === "open" ? "" : `?filter=${filter}`;
  const base = selectedId ? `${root}/${selectedId}` : root;

  // thread data
  let thread: React.ReactNode = <EmptyState icon={MessageSquare} sketch="peek" title="No queries here" body={portal === "admin" ? "Queries come here when no trainer on the batch can take them, or when one is handed to an admin." : "Questions from your trainees show up here as soon as they ask."} className="h-full" />;
  let reassign: React.ReactNode = null;
  if (selected) {
    const q = selected.q;
    const name = `${selected.first} ${selected.last}`.trim();
    const [messages, activity] = await Promise.all([
      db.query.queryMessages.findMany({ where: eq(s.queryMessages.queryId, q.id), orderBy: asc(s.queryMessages.createdAt) }),
      q.activityId ? db.query.activities.findFirst({ where: eq(s.activities.id, q.activityId) }) : null,
    ]);
    const people = await db.query.users.findMany({ where: inArray(s.users.id, [...new Set(messages.map((m) => m.authorId))]) });
    const linkedIds = messages.map((m) => m.linkedActivityId).filter(Boolean) as string[];
    const linked = linkedIds.length ? await db.query.activities.findMany({ where: inArray(s.activities.id, linkedIds) }) : [];
    const state = await loadProgramState(q.enrolmentId, selected.traineeId);
    const resources = (state?.items ?? []).map((i) => ({ id: i.activity.id, label: `${unitLabel(i.unit, i.dayOrder)} · ${i.label} · ${i.activity.title}` }));
    const staff = await db.query.users.findMany({
      where: and(inArray(s.users.role, ["trainer", "admin"]), ne(s.users.status, "deactivated"), ne(s.users.id, user.id)),
      orderBy: asc(s.users.firstName),
    });
    const meta = [name, selected.batchName, activity ? `about ${itemLabel(activity)} · ${activity.title}` : null].filter(Boolean).join(" · ");
    const status: { label: string; tone: Tone } = overdue(q)
      ? { label: `Overdue · ${age(q.createdAt, now)}`, tone: "error" }
      : isOpen(q)
        ? { label: `Open · ${age(q.createdAt, now)}`, tone: "warning" }
        : q.status === "resolved"
          ? { label: "Resolved", tone: "success" }
          : { label: "Answered", tone: "success" };

    reassign = isOpen(q) ? (
      <ReassignButton
        queryId={q.id}
        backHref={root}
        title={q.title}
        meta={`${name} · ${age(q.createdAt, now)} open`}
        people={staff.map((p) => ({ id: p.id, label: `${fullName(p)} · ${p.role === "admin" ? "L&D admin" : (p.jobTitle ?? "Trainer")}` }))}
      />
    ) : null;

    thread = (
      <div className="flex h-full flex-col gap-5 p-6 lg:px-8 lg:py-7">
        <header>
          <Link href={`${root}${qs}`} className="mb-3 inline-flex items-center gap-1 text-body font-medium text-muted hover:text-brand-600 lg:hidden">
            <ArrowLeft className="size-4" aria-hidden /> All queries
          </Link>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <h2 className="min-w-0 flex-1 text-title-md font-semibold text-primary">{q.title}</h2>
            <div className="flex flex-wrap items-center gap-2.5">
              {isOpen(q) && <MarkAnsweredButton queryId={q.id} traineeFirstName={selected.first} />}
              {reassign}
              {!isOpen(q) && <Badge tone={status.tone}>{status.label}</Badge>}
            </div>
          </div>
          {isOpen(q) && (
            <p className="mt-2">
              <Badge tone={status.tone}>{status.label}</Badge>
            </p>
          )}
          {escalatedTo(q) && (
            <p className="mt-2 rounded-md bg-warning-bg px-3 py-2 text-caption font-medium text-warning">
              Escalated: {escalatedTo(q)} hasn’t answered in {age(q.createdAt, now)}. You can reply, or hand it back to them or someone else.
            </p>
          )}
          <p className="mt-1.5 text-caption text-muted">
            {portal === "trainer" ? (
              <Link href={`/train/trainees/${selected.traineeId}`} className="hover:text-brand-600 hover:underline">
                {name}
              </Link>
            ) : (
              name
            )}
            {" · "}
            {selected.batchName}
            {activity && (
              <>
                {" · about "}
                <CategoryTag category={categoryOf(activity.type)} className="align-middle">
                  {itemLabel(activity)}
                </CategoryTag>{" "}
                {activity.title}
              </>
            )}
          </p>
        </header>
        <ol className="flex flex-col gap-4">
          {messages.map((m) => {
            const p = people.find((x) => x.id === m.authorId);
            const pname = p ? fullName(p) : "Unknown";
            const staffMsg = p?.role !== "trainee";
            const link = linked.find((l) => l.id === m.linkedActivityId);
            return (
              <li key={m.id} className="flex gap-3">
                <Avatar name={pname} src={p?.photoUrl} size={40} />
                <div className={cn("min-w-0 flex-1 rounded-lg px-4 py-3", staffMsg ? "bg-brand-25 ring-1 ring-brand-50" : "bg-inset")}>
                  <p className="text-body">
                    <span className="font-semibold text-strong">{p?.id === user.id ? "You" : pname}</span>
                    <span className="text-caption text-muted"> · {formatRelative(m.createdAt, now)}</span>
                  </p>
                  <p className="mt-1.5 whitespace-pre-wrap text-body text-secondary">{m.body}</p>
                  {m.attachment && (
                    <a href={m.attachment.url} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1.5 text-caption font-semibold text-brand-600 hover:underline">
                      <Paperclip className="size-3.5" aria-hidden /> {m.attachment.name}
                    </a>
                  )}
                  {link && (
                    <p className="mt-2 flex w-fit items-center gap-2 rounded-md border border-divider bg-surface px-3 py-2 text-caption font-medium text-strong">
                      <CategoryTag category={categoryOf(link.type)} /> {link.title}
                    </p>
                  )}
                  <span className="sr-only">Sent {formatDateTime(m.createdAt)}</span>
                </div>
              </li>
            );
          })}
        </ol>
        <div className="mt-auto pt-4">
          {q.status === "resolved" ? (
            <p className="rounded-md bg-inset px-4 py-3 text-body text-tertiary">{selected.first} marked this resolved. They can raise a new query if they need more help.</p>
          ) : (
            <QueryComposer queryId={q.id} traineeFirstName={selected.first} resources={resources} blobEnabled={!!process.env.BLOB_READ_WRITE_TOKEN} />
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="-mx-4 -my-6 grid min-h-[calc(100dvh-4rem)] sm:-mx-6 lg:-mx-10 lg:-my-9 lg:grid-cols-[380px_minmax(0,1fr)]">
      <section aria-label="Queries" className={cn("flex flex-col gap-4 border-subtle bg-inset px-5 py-7 lg:border-r", selectedId && "max-lg:hidden")}>
        <header>
          <h1 className="text-title-md font-bold text-primary">Queries</h1>
          <p className="mt-1.5 text-body text-muted">
            {portal === "admin" ? "Queries no trainer could take, and ones handed to an admin. Reply yourself or assign a trainer." : "Questions from your trainees, open and answered. You own every reply."}
          </p>
        </header>
        <div>
          <Tabs
            label="Filter queries"
            active={filter}
            items={[
              { key: "open", label: "Open", count: open.length, href: base },
              { key: "answered", label: "Answered", count: answered.length, href: `${base}?filter=answered` },
              { key: "all", label: "All", href: `${base}?filter=all` },
            ]}
          />
        </div>
          {list.length ? (
            <ul className="flex flex-col gap-2">
              {list.map((r) => {
                const on = r.q.id === selected?.q.id;
                const late = overdue(r.q);
                return (
                  <li key={r.q.id}>
                    <Link
                      href={`${root}/${r.q.id}${qs}`}
                      aria-current={on ? "page" : undefined}
                      className={cn("flex gap-3 rounded-lg border px-4 py-3.5", on ? "border-brand-500 bg-surface" : "border-transparent hover:bg-surface")}
                    >
                      <Avatar name={`${r.first} ${r.last}`} size={32} />
                      <span className="min-w-0 flex-1">
                        <span className="block text-caption text-tertiary">{`${r.first} ${r.last.slice(0, 1)}.`.trim()}</span>
                        <span className="mt-0.5 line-clamp-2 block text-body font-semibold text-primary">{r.q.title}</span>
                        <span className="mt-1.5 flex items-center justify-between gap-2">
                          <span className="truncate text-caption text-muted">
                            {r.batchName} · {age(r.q.createdAt, now)}
                          </span>
                          {isOpen(r.q) ? (
                            <Badge tone={late ? "error" : "warning"}>{late ? "Overdue" : "Open"}</Badge>
                          ) : (
                            <Badge tone="success">{r.q.status === "resolved" ? "Resolved" : "Answered"}</Badge>
                          )}
                        </span>
                        {escalatedTo(r.q) && <span className="mt-1 block text-caption font-medium text-warning">Escalated · with {escalatedTo(r.q)}</span>}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <EmptyState icon={MessageSquare} title={filter === "open" ? "No open queries" : "Nothing here yet"} body={filter === "open" ? "You're all caught up." : undefined} className="py-8" />
          )}
      </section>
      <section aria-label="Conversation" className={cn("min-w-0 bg-surface", !selectedId && "max-lg:hidden")}>
        {thread}
      </section>
    </div>
  );
}
