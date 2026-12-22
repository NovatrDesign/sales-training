import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, desc, eq, inArray } from "drizzle-orm";
import { ArrowLeft, MessageSquare, Paperclip } from "lucide-react";
import { db, schema as s } from "@/db";
import { Avatar } from "@/components/ui/avatar";
import { Badge, CategoryTag } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/card";
import { Tabs } from "@/components/ui/tabs";
import { AskQueryButton } from "@/components/learn/ask-query";
import { ThreadActions } from "@/components/learn/query-thread";
import { categoryOf, TYPE_LABEL } from "@/lib/categories";
import { formatDateTime, formatRelative } from "@/lib/time";
import { getTraineeEnrolments } from "@/server/learning";
import { fullName, requireUser } from "@/server/session";
import { cn } from "@/lib/cn";

export const metadata: Metadata = { title: "Queries" };

const STATUS = {
  open: { label: "Open", tone: "warning" },
  answered: { label: "Answered", tone: "success" },
  resolved: { label: "Resolved", tone: "success" },
  reassigned: { label: "Open", tone: "warning" },
} as const;

type Filter = "all" | "open" | "answered";

export default async function QueriesPage({ params, searchParams }: { params: Promise<{ id?: string[] }>; searchParams: Promise<{ filter?: string }> }) {
  const user = await requireUser("trainee");
  const { id: idParts } = await params;
  const selectedId = idParts?.[0];
  const filter = (["all", "open", "answered"].includes((await searchParams).filter ?? "") ? (await searchParams).filter : "all") as Filter;
  const { enrolments } = await getTraineeEnrolments(user.id);
  const enrolIds = enrolments.map((e) => e.enrolmentId);
  const blobEnabled = !!process.env.BLOB_READ_WRITE_TOKEN;

  const all = enrolIds.length ? await db.query.queries.findMany({ where: inArray(s.queries.enrolmentId, enrolIds), orderBy: desc(s.queries.updatedAt) }) : [];
  const isOpen = (q: (typeof all)[number]) => q.status === "open" || q.status === "reassigned";
  const isAnswered = (q: (typeof all)[number]) => q.status === "answered" || q.status === "resolved";
  const list = all.filter((q) => (filter === "open" ? isOpen(q) : filter === "answered" ? isAnswered(q) : true));
  // like the design, the first question opens straight away on wide screens; phones start on the list
  const selected = selectedId ? all.find((q) => q.id === selectedId) : list[0];
  if (selectedId && !selected) notFound();

  const qs = (f: Filter) => (f === "all" ? "" : `?filter=${f}`);
  const base = selectedId ? `/learn/queries/${selectedId}` : "/learn/queries";
  // item labels for the list ("Lecture 2 · 3 h ago")
  const itemIds = [...new Set(list.map((q) => q.activityId).filter(Boolean) as string[])];
  const items = itemIds.length ? await db.query.activities.findMany({ where: inArray(s.activities.id, itemIds), columns: { id: true, type: true, typeIndex: true } }) : [];
  const itemLabel = (id: string | null) => {
    const a = id ? items.find((x) => x.id === id) : undefined;
    return a ? `${TYPE_LABEL[a.type === "reading" ? "lecture" : a.type]} ${a.typeIndex}` : null;
  };

  return (
      <div className="-mx-4 -my-6 grid min-h-[calc(100dvh-4rem)] sm:-mx-6 lg:-mx-10 lg:-my-9 lg:grid-cols-[380px_minmax(0,1fr)]">
        <section aria-label="Your queries" className={cn("flex flex-col gap-4 border-subtle bg-inset px-5 py-7 lg:border-r", selectedId && "max-lg:hidden")}>
          <header>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h1 className="text-title-md font-bold text-primary">My queries</h1>
              {enrolIds.length > 0 && <AskQueryButton label="Raise a query" blobEnabled={blobEnabled} />}
            </div>
            <p className="mt-1.5 text-body text-muted">{enrolIds.length ? "Questions you've raised. Your trainer answers them here." : "Queries go to your batch's trainer, so you can raise one once you're in a batch. Until then, ask your L&D admin."}</p>
          </header>
          <div>
            <Tabs
              label="Filter queries"
              active={filter}
              items={[
                { key: "all", label: "All", count: all.length, href: base + qs("all") },
                { key: "open", label: "Open", count: all.filter(isOpen).length, href: base + qs("open") },
                { key: "answered", label: "Answered", count: all.filter(isAnswered).length, href: base + qs("answered") },
              ]}
            />
          </div>
          {list.length === 0 ? (
            <EmptyState icon={MessageSquare} title="No questions yet" body={enrolIds.length ? "Ask your trainer anything about today's videos." : "You're not in a batch right now."} />
          ) : (
            <ul className="flex flex-col gap-2">
              {list.map((q) => {
                const on = q.id === selected?.id;
                return (
                  <li key={q.id}>
                    <Link
                      href={`/learn/queries/${q.id}${qs(filter)}`}
                      aria-current={on ? "page" : undefined}
                      className={cn("block rounded-lg border px-4 py-3.5", on ? "border-brand-500 bg-surface" : "border-transparent hover:bg-surface")}
                    >
                      <span className="line-clamp-2 block text-body font-semibold text-primary">{q.title}</span>
                      <span className="mt-1.5 flex items-center justify-between gap-2">
                        <span className="truncate text-caption text-muted">{[itemLabel(q.activityId), formatRelative(q.updatedAt)].filter(Boolean).join(" · ")}</span>
                        <Badge tone={STATUS[q.status].tone}>{STATUS[q.status].label}</Badge>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
        <section aria-label="Conversation" className={cn("min-w-0 bg-surface", !selectedId && "max-lg:hidden")}>
          {selected ? <Thread queryId={selected.id} userId={user.id} filterQs={qs(filter)} /> : <EmptyState icon={MessageSquare} title="No questions yet" body={enrolIds.length ? "When you raise a query, the conversation with your trainer shows here." : "Once you're in a batch, your conversations with your trainer show here."} className="h-full" />}
        </section>
      </div>
  );
}

async function Thread({ queryId, userId, filterQs }: { queryId: string; userId: string; filterQs: string }) {
  const q = (await db.query.queries.findFirst({ where: eq(s.queries.id, queryId) }))!;
  const messages = await db.query.queryMessages.findMany({ where: eq(s.queryMessages.queryId, q.id), orderBy: asc(s.queryMessages.createdAt) });
  const authorIds = [...new Set(messages.map((m) => m.authorId).concat(q.ownerId ? [q.ownerId] : []))];
  const people = authorIds.length ? await db.query.users.findMany({ where: inArray(s.users.id, authorIds) }) : [];
  const person = (id: string) => people.find((p) => p.id === id);
  const activity = q.activityId ? await db.query.activities.findFirst({ where: eq(s.activities.id, q.activityId) }) : null;
  const linkedIds = messages.map((m) => m.linkedActivityId).filter(Boolean) as string[];
  const linked = linkedIds.length ? await db.query.activities.findMany({ where: inArray(s.activities.id, linkedIds) }) : [];
  const owner = q.ownerId ? person(q.ownerId) : null;
  const lastIsStaff = messages.length > 0 && messages[messages.length - 1]!.authorId !== userId;

  return (
    <div className="flex h-full flex-col">
      <header className="border-b border-divider px-6 py-6 lg:px-8">
        <Link href={`/learn/queries${filterQs}`} className="mb-3 inline-flex items-center gap-1 text-body font-medium text-muted hover:text-brand-600 lg:hidden">
          <ArrowLeft className="size-4" aria-hidden /> All queries
        </Link>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <h2 className="text-title-md font-semibold text-primary">{q.title}</h2>
          <Badge tone={STATUS[q.status].tone}>{STATUS[q.status].label}</Badge>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-caption text-muted">
          {activity && (
            <Link href={`/learn/item/${activity.id}`} className="inline-flex items-center gap-1.5 hover:underline">
              <CategoryTag category={categoryOf(activity.type)}>
                {TYPE_LABEL[activity.type === "reading" ? "lecture" : activity.type]} {activity.typeIndex}
              </CategoryTag>
              {activity.title}
            </Link>
          )}
          <span>{owner ? `With ${fullName(owner)}` : "With the L&D team"}</span>
          {q.status === "open" && <span>Usually replies within {owner?.replyWithinHours && owner.replyWithinHours > 24 ? `${Math.round(owner.replyWithinHours / 24)} working days` : "1 working day"}</span>}
        </div>
      </header>
      <ol className="flex flex-1 flex-col gap-5 overflow-y-auto px-6 py-5">
        {messages.map((m) => {
          const p = person(m.authorId);
          const mine = m.authorId === userId;
          const link = linked.find((l) => l.id === m.linkedActivityId);
          return (
            <li key={m.id} className="flex gap-3">
              <Avatar name={p ? fullName(p) : "Unknown"} src={p?.photoUrl} size={32} />
              <div className="min-w-0 flex-1">
                <p className="text-body">
                  <span className="font-semibold text-strong">{mine ? "You" : p ? fullName(p) : "Unknown"}</span>
                  {!mine && p && <span className="ml-1.5 text-caption text-muted">{p.role === "trainer" ? p.jobTitle ?? "Trainer" : "L&D admin"}</span>}
                  <span className="ml-1.5 text-caption text-muted">{formatDateTime(m.createdAt)}</span>
                </p>
                <div className={cn("mt-1.5 whitespace-pre-wrap rounded-lg px-4 py-3 text-body", mine ? "bg-inset text-body" : "bg-brand-25 text-body ring-1 ring-brand-50")}>{m.body}</div>
                {m.attachment && (
                  <a href={m.attachment.url} target="_blank" rel="noopener" className="mt-2 inline-flex items-center gap-1.5 text-caption font-semibold text-brand-600 hover:underline">
                    <Paperclip className="size-3.5" aria-hidden /> {m.attachment.name}
                  </a>
                )}
                {link && (
                  <Link href={`/learn/item/${link.id}`} className="mt-2 flex w-fit items-center gap-2 rounded-md border border-divider px-3 py-2 text-caption font-medium text-strong hover:bg-inset">
                    <CategoryTag category={categoryOf(link.type)} /> {link.title}
                  </Link>
                )}
              </div>
            </li>
          );
        })}
      </ol>
      <ThreadActions queryId={q.id} status={q.status} answered={lastIsStaff} />
    </div>
  );
}
