import type { Metadata } from "next";
import { desc, eq } from "drizzle-orm";
import { ScrollText } from "lucide-react";
import { Table, Td } from "@/components/staff/table";
import { Card, EmptyState, PageHeader } from "@/components/ui/card";
import { db, schema as s } from "@/db";
import { formatDateTime } from "@/lib/time";
import { requireUser } from "@/server/session";
import { describeAudit } from "@/server/staff";

export const metadata: Metadata = { title: "Audit log" };

const LIMIT = 200;

/** Read-only view of the append-only audit log (PRD §10). Filters and export come in Phase 2. */
export default async function AuditLog() {
  await requireUser("admin");
  const rows = await db
    .select({ ev: s.auditEvents, first: s.users.firstName, last: s.users.lastName })
    .from(s.auditEvents)
    .leftJoin(s.users, eq(s.users.id, s.auditEvents.actorId))
    .orderBy(desc(s.auditEvents.createdAt))
    .limit(LIMIT);
  return (
    <>
      <PageHeader title="Audit log" subtitle={`Every sign-in change, publish and permission change. Showing the latest ${LIMIT}.`} />
      <Card>
        {rows.length ? (
          <Table head={["When", "Who", "What", "Reason", "From"]} className="-my-6">
            {rows.map(({ ev, first, last }) => (
              <tr key={ev.id}>
                <Td className="whitespace-nowrap">{formatDateTime(ev.createdAt)}</Td>
                <Td className="font-semibold text-primary">{first ? `${first} ${last ?? ""}`.trim() : "System"}</Td>
                <Td>
                  {describeAudit(ev.action, ev.targetType)}
                  <span className="ml-2 font-mono text-micro text-muted">{ev.action}</span>
                </Td>
                <Td>{ev.reason ?? "–"}</Td>
                <Td className="whitespace-nowrap text-tertiary">{[ev.authMethod, ev.ip].filter(Boolean).join(" · ") || "–"}</Td>
              </tr>
            ))}
          </Table>
        ) : (
          <EmptyState icon={ScrollText} title="Nothing logged yet" body="Publishing, role changes, imports and password events appear here." />
        )}
      </Card>
    </>
  );
}
