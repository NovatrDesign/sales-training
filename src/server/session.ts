import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { eq } from "drizzle-orm";
import { auth, touchLastActive } from "@/auth";
import { PORTAL_HOME } from "@/auth.config";
import { db, schema as s } from "@/db";

type Role = "trainee" | "trainer" | "admin";

/** Server-side role check for every page and action (PRD §10 Security). */
export const requireUser = cache(async (role: Role) => {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");
  const user = await db.query.users.findFirst({ where: eq(s.users.id, session.user.id) });
  if (!user || user.status === "deactivated") redirect("/login");
  if (user.role !== role) redirect(PORTAL_HOME[user.role]);
  // after the response: the page doesn't wait on this write
  after(() => touchLastActive(user.id));
  return user;
});

/** Pages trainers and admins share: building programs and making batches. Trainees go home. */
export const requireStaff = cache(async () => {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");
  const user = await db.query.users.findFirst({ where: eq(s.users.id, session.user.id) });
  if (!user || user.status === "deactivated") redirect("/login");
  if (user.role !== "trainer" && user.role !== "admin") redirect(PORTAL_HOME[user.role]);
  // after the response: the page doesn't wait on this write
  after(() => touchLastActive(user.id));
  return user;
});

/** For server actions: same check, but throws instead of redirecting mid-mutation. */
export async function actionUser(role: Role) {
  const session = await auth();
  if (!session?.user?.id) throw new Error("Not signed in");
  const user = await db.query.users.findFirst({ where: eq(s.users.id, session.user.id) });
  if (!user || user.status === "deactivated" || user.role !== role) throw new Error("Not allowed");
  return user;
}

/** For actions every signed-in person can take on their own account (editing their profile). */
export async function actionAnyUser() {
  const session = await auth();
  if (!session?.user?.id) throw new Error("Not signed in");
  const user = await db.query.users.findFirst({ where: eq(s.users.id, session.user.id) });
  if (!user || user.status === "deactivated") throw new Error("Not allowed");
  return user;
}

/** For actions trainers and admins share (building programs, making batches). */
export async function actionStaff() {
  const session = await auth();
  if (!session?.user?.id) throw new Error("Not signed in");
  const user = await db.query.users.findFirst({ where: eq(s.users.id, session.user.id) });
  if (!user || user.status === "deactivated" || (user.role !== "trainer" && user.role !== "admin")) throw new Error("Not allowed");
  return user;
}

export const fullName = (u: { firstName: string; lastName: string }) => `${u.firstName} ${u.lastName}`.trim();
export const shortName = (u: { firstName: string; lastName: string }) => `${u.firstName}${u.lastName ? ` ${u.lastName[0]}.` : ""}`;
