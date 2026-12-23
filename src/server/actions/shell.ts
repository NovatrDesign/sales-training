"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { auth } from "@/auth";
import { ENROLMENT_COOKIE } from "@/server/learning";

async function uid() {
  const session = await auth();
  if (!session?.user?.id) throw new Error("Not signed in");
  return session.user.id;
}

/** Program switcher (decision Q2): stores the selected enrolment in a cookie. */
export async function switchProgram(enrolmentId: string) {
  const userId = await uid();
  const e = await db.query.enrolments.findFirst({ where: and(eq(s.enrolments.id, enrolmentId), eq(s.enrolments.userId, userId)) });
  if (!e) throw new Error("Not your enrolment");
  (await cookies()).set(ENROLMENT_COOKIE, enrolmentId, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 365 });
  revalidatePath("/learn", "layout");
}

export async function markNotificationsRead(ids?: string[]) {
  const userId = await uid();
  await db
    .update(s.notifications)
    .set({ readAt: new Date() })
    .where(and(eq(s.notifications.userId, userId), isNull(s.notifications.readAt), ids?.length ? inArray(s.notifications.id, ids) : undefined));
}

/** First sign-in choice made. The tour only follows if they picked it; the video and guide cover the same ground. */
export async function markWelcomeSeen(startTour: boolean) {
  const userId = await uid();
  await db.update(s.users).set({ welcomeSeenAt: new Date(), tourDoneAt: startTour ? null : new Date() }).where(eq(s.users.id, userId));
  revalidatePath("/", "layout");
}

export async function markTourDone() {
  const userId = await uid();
  await db.update(s.users).set({ tourDoneAt: new Date() }).where(eq(s.users.id, userId));
}

/** Restart the quick tour from Help (Handoff §8). */
export async function restartTour() {
  const userId = await uid();
  await db.update(s.users).set({ tourDoneAt: null }).where(eq(s.users.id, userId));
  revalidatePath("/", "layout");
}
