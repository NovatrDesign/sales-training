import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { and, eq, inArray } from "drizzle-orm";
import { Trash2 } from "lucide-react";
import { auth } from "@/auth";
import { PORTAL_HOME } from "@/auth.config";
import { Logo } from "@/components/brand";
import { LinkButton } from "@/components/ui/button";
import { db, schema as s } from "@/db";
import { fullName } from "@/server/session";
import { formatDateTime } from "@/lib/time";

export const metadata: Metadata = { title: "Deleted" };

const WHAT: Record<string, string> = { "program.delete": "program", "department.delete": "department", "program.delete_item": "item" };

/**
 * Where a link to a deleted program, department or item leads people who can't read the audit log
 * (src/server/deleted.ts): what it was, who deleted it and when. Only delete entries are shown here.
 */
export default async function Deleted({ searchParams }: { searchParams: Promise<{ e?: string }> }) {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");
  const me = await db.query.users.findFirst({ where: eq(s.users.id, session.user.id) });
  if (!me || me.status === "deactivated") redirect("/login");
  const home = PORTAL_HOME[me.role];
  const { e } = await searchParams;
  const ev = e && /^[0-9a-f-]{36}$/i.test(e) ? await db.query.auditEvents.findFirst({ where: and(eq(s.auditEvents.id, e), inArray(s.auditEvents.action, Object.keys(WHAT))) }) : null;
  if (!ev) redirect(home);
  const actor = ev.actorId ? await db.query.users.findFirst({ where: eq(s.users.id, ev.actorId) }) : null;
  const before = (ev.before ?? {}) as { name?: string; title?: string };
  const what = WHAT[ev.action]!;
  const name = before.name ?? before.title;

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-8 bg-page px-4 py-12">
      <Logo />
      <section className="w-full max-w-[440px] rounded-xl border border-subtle bg-surface p-8 text-center shadow-sm" aria-labelledby="deleted-title">
        <span className="mx-auto inline-flex size-12 items-center justify-center rounded-full bg-error-bg text-error">
          <Trash2 className="size-5" aria-hidden />
        </span>
        <h1 id="deleted-title" className="mt-4 text-title-lg font-bold text-primary">
          {name ? `“${name}” was deleted` : `This ${what} was deleted`}
        </h1>
        <p className="mt-2 text-body text-secondary">
          {actor ? `${fullName(actor)}${actor.id === me.id ? " (you)" : ""}` : "Someone"} deleted this {what} on {formatDateTime(ev.createdAt)}. The link you opened no longer leads anywhere.
        </p>
        <LinkButton href={home} className="mt-6">
          Go to your dashboard
        </LinkButton>
      </section>
    </main>
  );
}
