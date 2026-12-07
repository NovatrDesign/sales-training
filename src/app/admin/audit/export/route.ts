import { csvResponse } from "@/lib/csv";
import { istYmd } from "@/lib/time";
import { asAuditPeriod, asKind, auditAll, auditEntry, fullWhen } from "@/server/audit-log";
import { routeUser } from "@/server/route-user";

export const runtime = "nodejs";

/**
 * Audit log downloads (Figma 1244:9951, 1271:3634).
 *   ?kind &period → CSV of every matching entry
 *   ?entry=<id>   → that one entry as JSON, names resolved and the raw before/after kept
 */
export async function GET(req: Request) {
  const user = await routeUser("admin");
  if (!user) return new Response("Not found", { status: 404 });
  const q = new URL(req.url).searchParams;

  const id = q.get("entry");
  if (id) {
    const e = await auditEntry(id);
    if (!e) return new Response("Not found", { status: 404 });
    const body = {
      id: e.id,
      at: e.createdAt.toISOString(),
      action: e.rawAction,
      summary: e.action,
      details: e.details,
      doneBy: { name: e.who, role: e.whoRole },
      target: { type: e.targetType, id: e.targetId, name: e.target?.name ?? null },
      changes: e.changes,
      reason: e.reason,
      signedInWith: e.authMethod,
      ip: e.ip,
      raw: e.raw,
    };
    return new Response(JSON.stringify(body, null, 2), {
      headers: {
        "content-type": "application/json; charset=utf-8",
        "content-disposition": `attachment; filename="audit-entry-${e.id.slice(0, 8)}.json"`,
        "cache-control": "no-store",
      },
    });
  }

  const kind = asKind(q.get("kind") ?? undefined);
  const period = asAuditPeriod(q.get("period") ?? undefined);
  const rows = await auditAll(kind, period);
  const lines = [
    ["When", "Who", "Role", "Action", "Details", "Type", "Changes", "Reason", "Signed in with", "IP address", "Action code"],
    ...rows.map((r) => [
      fullWhen(r.createdAt),
      r.who,
      r.whoRole,
      r.action,
      r.details,
      r.kindLabel,
      r.changes.map((c) => `${c.label}: ${c.before ?? "not set"} → ${c.after ?? "removed"}`).join("; "),
      r.reason,
      r.authMethod,
      r.ip,
      r.rawAction,
    ]),
  ];
  return csvResponse(lines, `audit-log-${kind ?? "all"}-${period}-${istYmd(new Date())}.csv`);
}
