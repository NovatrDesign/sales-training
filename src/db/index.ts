import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

const globalForDb = globalThis as unknown as { pg?: ReturnType<typeof postgres> };

function client() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  // Neon and Vercel Postgres both accept a standard connection string.
  return postgres(url, {
    max: 10,
    prepare: false,
    // PERF_LOG=1 prints every query (local profiling only)
    ...(process.env.PERF_LOG ? { debug: (_c: number, q: string) => console.log(`[q] ${Date.now()} ${q.replace(/\s+/g, " ").slice(0, 140)}`) } : {}),
  });
}

const pg = globalForDb.pg ?? client();
if (process.env.NODE_ENV !== "production") globalForDb.pg = pg;

export const db = drizzle(pg, { schema });
export { schema };
