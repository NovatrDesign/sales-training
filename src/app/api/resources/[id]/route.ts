import { eq } from "drizzle-orm";
import { auth } from "@/auth";
import { db, schema as s } from "@/db";
import { mayDownload, openable, recordOpen } from "@/server/resources";

export const runtime = "nodejs";

/** Downloads a file from the resource library: checks they may keep a copy, counts it, then sends the file. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await auth();
  if (!session?.user?.id) return new Response("Sign in to open this", { status: 401 });
  const user = await db.query.users.findFirst({ where: eq(s.users.id, session.user.id), columns: { id: true, role: true, status: true } });
  if (!user || user.status === "deactivated") return new Response("Sign in to open this", { status: 401 });
  const r = /^[0-9a-f-]{36}$/i.test(id) ? await openable(user, id) : null;
  if (!r?.fileUrl) return new Response("This isn't in the library any more.", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  if (!mayDownload(user, r)) return new Response("This can only be viewed inside the portal.", { status: 403, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  await recordOpen(user.id, r.id).catch((e) => console.error("[resources] open", e)); // never blocks the download
  return new Response(null, { status: 302, headers: { Location: `${r.fileUrl}?download=1`, "Cache-Control": "private, no-store" } });
}
