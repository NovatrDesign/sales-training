/**
 * Destructive or sample-data scripts run only against a local database, unless the person
 * running them sets ALLOW_REMOTE_DB_SCRIPTS=1 on purpose (for example, a separate demo database).
 * Checking NODE_ENV alone isn't enough: a laptop pointed at the production DATABASE_URL has no
 * NODE_ENV set.
 */
export function assertSafeTarget(what: string) {
  if (process.env.NODE_ENV === "production" || process.env.VERCEL_ENV === "production") {
    throw new Error(`Refusing to ${what} in production`);
  }
  const url = process.env.DATABASE_URL ?? "";
  let host = "";
  try {
    host = new URL(url).hostname;
  } catch {
    throw new Error("DATABASE_URL is missing or invalid");
  }
  const local = ["localhost", "127.0.0.1", "::1", "[::1]"].includes(host);
  if (!local && process.env.ALLOW_REMOTE_DB_SCRIPTS !== "1") {
    throw new Error(`Refusing to ${what} on remote database host "${host}". Set ALLOW_REMOTE_DB_SCRIPTS=1 only for a throwaway demo database, never production.`);
  }
}
