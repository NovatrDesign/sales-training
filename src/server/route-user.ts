import "server-only";
import { eq } from "drizzle-orm";
import { auth } from "@/auth";
import { db, schema as s } from "@/db";

/** For route handlers (downloads): the signed-in user if they have this role, else null. */
export async function routeUser(role: "trainee" | "trainer" | "admin") {
  const session = await auth();
  if (!session?.user?.id) return null;
  const user = await db.query.users.findFirst({ where: eq(s.users.id, session.user.id) });
  if (!user || user.status === "deactivated" || user.role !== role) return null;
  return user;
}
