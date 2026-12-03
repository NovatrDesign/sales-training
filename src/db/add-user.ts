/**
 * Creates (or updates the role of) a staff account. Phase 1 has no admin screens yet, so this is
 * how the first admin and trainers get in on a new database.
 *
 *   npm run user:add -- --email jane.doe@novatr.com --first Jane --last Doe --role admin
 *
 * The person then signs in with Google, or uses "Forgot password" on the login page to set a
 * password. No password is created or printed here.
 */
import "dotenv/config";
import { parseArgs } from "node:util";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as s from "./schema";

const { values } = parseArgs({
  options: { email: { type: "string" }, first: { type: "string" }, last: { type: "string", default: "" }, role: { type: "string", default: "admin" } },
});
const email = values.email?.trim().toLowerCase();
const role = values.role as "admin" | "trainer" | "trainee";
const domain = (process.env.ALLOWED_EMAIL_DOMAIN ?? "novatr.com").toLowerCase();

if (!email || !values.first) throw new Error("Usage: npm run user:add -- --email name@" + domain + " --first Name [--last Surname] [--role admin|trainer]");
if (!email.endsWith("@" + domain)) throw new Error(`Only @${domain} addresses can sign in`);
if (!["admin", "trainer"].includes(role)) throw new Error("--role must be admin or trainer (trainees are enrolled through a batch)");

const pg = postgres(process.env.DATABASE_URL!, { max: 1 });
const db = drizzle(pg, { schema: s });
const existing = await db.query.users.findFirst({ where: eq(s.users.email, email) });
if (existing) {
  await db.update(s.users).set({ role, status: existing.status === "deactivated" ? "invited" : existing.status }).where(eq(s.users.id, existing.id));
  console.log(`Updated ${email}: role is now ${role}`);
} else {
  await db.insert(s.users).values({ email, firstName: values.first, lastName: values.last ?? "", role, status: "invited" });
  console.log(`Created ${role} ${email}. They can sign in with Google, or set a password with "Forgot password".`);
}
await pg.end();
