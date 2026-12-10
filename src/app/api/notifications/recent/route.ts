import { NextResponse, type NextRequest } from "next/server";
import { and, asc, eq, gt, inArray, isNull } from "drizzle-orm";
import { auth } from "@/auth";
import { db, schema as s } from "@/db";
import { QUERY_EVENTS } from "@/lib/query-events";

export const dynamic = "force-dynamic";

/**
 * Unread query notifications (a new query, a follow-up, a reply, a hand-over) created after
 * `since`, for the pop-up cards (src/components/shell/query-popups.tsx). They also stay in the bell.
 */
export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ items: [] }, { status: 401 });
  const raw = req.nextUrl.searchParams.get("since");
  // `since` is the last one the page saw, in milliseconds; the database keeps microseconds, so
  // step past the rest of that millisecond or the same notification comes back every time
  const since = raw && !Number.isNaN(Date.parse(raw)) ? new Date(Date.parse(raw) + 1) : new Date();
  const rows = await db
    .select({ id: s.notifications.id, title: s.notifications.title, body: s.notifications.body, href: s.notifications.href, event: s.notifications.event, createdAt: s.notifications.createdAt })
    .from(s.notifications)
    .where(and(eq(s.notifications.userId, session.user.id), inArray(s.notifications.event, [...QUERY_EVENTS]), isNull(s.notifications.readAt), gt(s.notifications.createdAt, since)))
    .orderBy(asc(s.notifications.createdAt))
    .limit(5);
  return NextResponse.json({ items: rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() })) }, { headers: { "Cache-Control": "no-store" } });
}
