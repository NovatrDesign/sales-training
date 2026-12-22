import "server-only";
import { sql } from "drizzle-orm";

/**
 * How many units a batch runs for: those of the program version it started with. A program's own
 * `lengthDays` follows its newest version, so using it would stretch (or cut) batches already
 * running on an older one. For queries that select from or join `batches`.
 */
export const batchLength = sql<number>`greatest(1, (select count(*)::int from "days" where "days"."version_id" = "batches"."program_version_id"))`;
