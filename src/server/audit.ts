import "server-only";
import { headers } from "next/headers";
import { db, schema } from "@/db";

/** Append an entry to the audit log (append-only; enforced by a DB trigger). */
export async function audit(entry: {
  actorId: string | null;
  action: string;
  targetType: string;
  targetId?: string | null;
  before?: unknown;
  after?: unknown;
  reason?: string | null;
  authMethod?: string | null;
}) {
  let ip: string | null = null;
  try {
    const h = await headers();
    ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? h.get("x-real-ip");
  } catch {
    /* outside a request */
  }
  await db.insert(schema.auditEvents).values({ ...entry, ip });
}
