import { eq } from "drizzle-orm";
import { auth } from "@/auth";
import { db, schema as s } from "@/db";
import { openable, recordOpen } from "@/server/resources";

export const runtime = "nodejs";

/** Opens something from the resource library: checks they may, counts it, then goes to the file or link. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await auth();
  if (!session?.user?.id) return new Response("Sign in to open this", { status: 401 });
  const user = await db.query.users.findFirst({ where: eq(s.users.id, session.user.id), columns: { id: true, role: true, status: true } });
  if (!user || user.status === "deactivated") return new Response("Sign in to open this", { status: 401 });
  const r = /^[0-9a-f-]{36}$/i.test(id) ? await openable(user, id) : null;
  const to = r?.fileUrl ?? r?.linkUrl;
  if (!r || !to) return new Response("This isn't in the library any more.", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  await recordOpen(user.id, r.id).catch((e) => console.error("[resources] open", e)); // never blocks opening it
  return new Response(null, { status: 302, headers: { Location: to, "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" } });
}
