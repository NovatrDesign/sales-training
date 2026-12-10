import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, ChevronLeft, ChevronRight, Download, ScrollText, Trash2 } from "lucide-react";
import { CopyLinkButton, EntryPanel, ScrollToRow } from "@/components/admin/audit-entry";
import { ListFilters } from "@/components/staff/list-filters";
import { Table, Td } from "@/components/staff/table";
import { Badge } from "@/components/ui/badge";
import { buttonClass, LinkButton } from "@/components/ui/button";
import { Card, EmptyState, PageHeader } from "@/components/ui/card";
import { Tabs } from "@/components/ui/tabs";
import { cn } from "@/lib/cn";
import { AUDIT_KINDS, AUDIT_PAGE, AUDIT_PERIODS, asAuditPeriod, asKind, auditEntry, auditPage, fullWhen, whenLabel, type AuditKind, type AuditRow } from "@/server/audit-log";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Audit log" };

type Search = { kind?: string; period?: string; page?: string; entry?: string; highlight?: string; deleted?: string };

/** Append-only audit log (PRD §10, Figma 1244:9951) with the entry panel (1271:3634). */
export default async function AuditLog({ searchParams }: { searchParams: Promise<Search> }) {
  await requireUser("admin");
  const sp = await searchParams;
  const kind = asKind(sp.kind);
  const period = asAuditPeriod(sp.period);
  const page = Math.max(1, Math.floor(Number(sp.page)) || 1);
  const [{ rows, total, counts }, entry] = await Promise.all([auditPage(kind, period, page), sp.entry ? auditEntry(sp.entry) : null]);
  if (sp.entry && !entry) notFound();

  const href = (over: Partial<Search>) => {
    const q = new URLSearchParams();
    const next = { kind: kind ?? undefined, period: period === "30d" ? undefined : period, page: page > 1 ? String(page) : undefined, ...over };
    for (const [k, v] of Object.entries(next)) if (v) q.set(k, v);
    const s = q.toString();
    return s ? `/admin/audit?${s}` : "/admin/audit";
  };
  const all = Object.values(counts).reduce((a, b) => a + b, 0);
  const pages = Math.max(1, Math.ceil(total / AUDIT_PAGE));
  const highlight = sp.highlight && rows.some((r) => r.id === sp.highlight) ? sp.highlight : null;
  const deletedWhat = sp.deleted === "program" || sp.deleted === "department" || sp.deleted === "item" ? sp.deleted : null;
  const exportHref = `/admin/audit/export?${new URLSearchParams({ ...(kind && { kind }), period }).toString()}`;

  return (
    <>
      <PageHeader
        title="Audit log"
        subtitle="Every publish, role change, reassignment and sign-in. Records are kept long-term and can't be edited."
        actions={
          <a href={exportHref} className={buttonClass("secondary")} download>
            <Download className="size-4" aria-hidden />
            Export CSV
          </a>
        }
      />
      <div className="overflow-x-auto [&_a]:whitespace-nowrap [&_nav]:w-max [&_nav]:min-w-full">
        <Tabs
          label="Kind of change"
          active={kind ?? "all"}
          items={[
            { key: "all", label: "All", count: all, href: href({ kind: undefined, page: undefined }) },
            ...(Object.keys(AUDIT_KINDS) as AuditKind[]).map((k) => ({ key: k, label: AUDIT_KINDS[k].label, count: counts[k], href: href({ kind: k, page: undefined }) })),
          ]}
        />
      </div>
      <ListFilters
        selects={[
          {
            key: "period",
            label: AUDIT_PERIODS["30d"],
            options: (Object.keys(AUDIT_PERIODS) as (keyof typeof AUDIT_PERIODS)[]).filter((p) => p !== "30d").map((p) => ({ value: p, label: AUDIT_PERIODS[p] })),
          },
        ]}
      />
      {highlight && deletedWhat && (
        <p role="status" className="flex items-center gap-2 rounded-lg border border-error/30 bg-error-bg px-4 py-3 text-body text-primary">
          <Trash2 className="size-4 shrink-0 text-error" aria-hidden />
          The {deletedWhat} you opened has been deleted. The highlighted entry shows who deleted it and when.
        </p>
      )}
      <Card>
        {rows.length ? (
          <>
            <Table head={["When", "Who", "Action", "Details", "Type"]} className="-mt-6">
              {rows.map((r) => (
                <tr key={r.id} id={`audit-${r.id}`} className={cn("relative scroll-mt-24 hover:bg-mutedbg/60", entry?.id === r.id && "bg-brand-25", highlight === r.id && "bg-brand-25 animate-blink")}>
                  <Td className="whitespace-nowrap">
                    <time dateTime={r.createdAt.toISOString()} title={fullWhen(r.createdAt)}>
                      {whenLabel(r.createdAt)}
                    </time>
                  </Td>
                  <Td className="whitespace-nowrap font-semibold text-primary">{r.who}</Td>
                  <Td className="min-w-[180px]">
                    <Link href={href({ entry: r.id })} scroll={false} className="font-semibold text-primary after:absolute after:inset-0 hover:text-brand-600">
                      {r.action}
                    </Link>
                  </Td>
                  <Td className="min-w-[220px] text-tertiary">{r.details ?? "–"}</Td>
                  <Td>
                    <Badge tone={r.tone}>{r.kindLabel}</Badge>
                  </Td>
                </tr>
              ))}
            </Table>
            <nav aria-label="Pages" className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-divider pt-4 text-body text-tertiary">
              <span>
                {(page - 1) * AUDIT_PAGE + 1}–{Math.min(page * AUDIT_PAGE, total)} of {total}
              </span>
              <span className="flex gap-2">
                {page > 1 && (
                  <LinkButton variant="secondary" size="sm" href={href({ page: page > 2 ? String(page - 1) : undefined })} icon={<ChevronLeft className="size-4" aria-hidden />}>
                    Newer
                  </LinkButton>
                )}
                {page < pages && (
                  <LinkButton variant="secondary" size="sm" href={href({ page: String(page + 1) })} iconRight={<ChevronRight className="size-4" aria-hidden />}>
                    Older
                  </LinkButton>
                )}
              </span>
            </nav>
          </>
        ) : (
          <EmptyState
            icon={ScrollText}
            title={page > 1 ? "No more entries" : "Nothing logged in this period"}
            body={page > 1 ? "You've reached the oldest entry." : "Try a longer period or another tab."}
            action={page > 1 ? <LinkButton variant="secondary" href={href({ page: undefined })}>Back to newest</LinkButton> : undefined}
          />
        )}
      </Card>
      {entry && <Entry e={entry} closeHref={href({ entry: undefined })} />}
      {highlight && <ScrollToRow id={`audit-${highlight}`} />}
    </>
  );
}

function Entry({ e, closeHref }: { e: AuditRow; closeHref: string }) {
  const facts: [string, React.ReactNode][] = [
    ["Done by", <Who key="w" name={e.who} sub={e.whoRole} />],
    ...(e.target ? [[e.target.kind === "user" ? "Person" : label(e.target.kind), <Who key="t" name={e.target.name} sub={e.target.sub} />] as [string, React.ReactNode]] : []),
    ...(e.authMethod ? [["Signed in with", e.authMethod] as [string, React.ReactNode]] : []),
    ...(e.ip ? [["IP address", <span key="ip" className="font-mono">{e.ip}</span>] as [string, React.ReactNode]] : []),
  ];
  return (
    <EntryPanel closeHref={closeHref} labelledBy="entry-title">
      <div className="pr-10">
        <Badge tone={e.tone}>{e.kindLabel}</Badge>
        <h2 id="entry-title" className="mt-3 text-title-lg font-bold text-primary">
          {e.action}
        </h2>
        <p className="mt-1 text-body text-tertiary">{fullWhen(e.createdAt)}</p>
        {e.details && <p className="mt-2 text-body text-secondary">{e.details}</p>}
      </div>
      <dl className="divide-y divide-divider rounded-lg border border-divider">
        {facts.map(([k, v]) => (
          <div key={k} className="flex items-start justify-between gap-4 px-4 py-3 text-body">
            <dt className="text-tertiary">{k}</dt>
            <dd className="text-right text-primary">{v}</dd>
          </div>
        ))}
      </dl>
      {e.changes.length > 0 && (
        <section>
          <h3 className="mb-2 text-body font-semibold text-primary">What changed</h3>
          <ul className="space-y-2">
            {e.changes.map((c) => (
              <li key={c.label} className="rounded-lg bg-mutedbg px-4 py-3 text-body">
                <span className="block text-caption font-semibold text-tertiary">{c.label}</span>
                <span className="mt-1 flex flex-wrap items-center gap-2">
                  {c.before != null ? <span className="rounded-md bg-surface px-2 py-0.5 text-secondary line-through decoration-muted">{c.before}</span> : <span className="text-muted">Not set</span>}
                  <ArrowRight className="size-4 shrink-0 text-muted" aria-label="to" />
                  {c.after != null ? <span className="rounded-md bg-brand-50 px-2 py-0.5 font-semibold text-brand-600">{c.after}</span> : <span className="text-muted">Removed</span>}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section>
        <h3 className="mb-2 text-body font-semibold text-primary">Reason</h3>
        <p className="rounded-lg bg-mutedbg px-4 py-3 text-body text-secondary">{e.reason ?? "No reason was asked for this change."}</p>
      </section>
      <div className="mt-auto flex flex-wrap gap-3 border-t border-divider pt-4">
        <CopyLinkButton />
        <a href={`/admin/audit/export?entry=${e.id}`} className={buttonClass("secondary")} download>
          <Download className="size-4" aria-hidden />
          Export entry
        </a>
      </div>
    </EntryPanel>
  );
}

const label = (k: string) => k.charAt(0).toUpperCase() + k.slice(1);

function Who({ name, sub }: { name: string; sub?: string | null }) {
  return (
    <>
      <span className="block font-semibold">{name}</span>
      {sub && <span className="block text-caption text-tertiary">{sub}</span>}
    </>
  );
}
