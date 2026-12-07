"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema as s } from "@/db";
import { fileUrlOwner } from "@/lib/uploads";
import { actionUser } from "@/server/session";
import { TRAINEE_EVENT_ROWS } from "@/server/trainee-events";

type Result = { ok: true } | { ok: false; error: string };
const fail = (e: unknown): Result => ({ ok: false, error: e instanceof z.ZodError ? e.issues[0]!.message : (e as Error).message });

const profileInput = z.object({
  firstName: z.string().trim().min(1, "Enter your first name.").max(60),
  lastName: z.string().trim().max(60),
  phone: z
    .string()
    .trim()
    .max(20)
    .refine((v) => !v || /^\+?[0-9 ()-]{7,20}$/.test(v), "Enter a phone number like +91 98765 43210."),
  location: z.string().trim().max(80),
  bio: z.string().trim().max(300, "Keep the bio under 300 characters."),
  photoUrl: z.string().max(400).nullable(),
});
export type TraineeProfileInput = z.input<typeof profileInput>;

/** "Edit profile" (Figma 1265:3324). Email, department, manager and batch are managed by L&D. */
export async function updateTraineeProfile(input: TraineeProfileInput): Promise<Result> {
  try {
    const user = await actionUser("trainee");
    const d = profileInput.parse(input);
    if (d.photoUrl && d.photoUrl !== user.photoUrl && (fileUrlOwner(d.photoUrl) !== user.id || !/\/photos\//.test(d.photoUrl))) throw new Error("Upload the photo again.");
    await db
      .update(s.users)
      .set({ firstName: d.firstName, lastName: d.lastName, phone: d.phone || null, location: d.location || null, bio: d.bio || null, photoUrl: d.photoUrl, updatedAt: new Date() })
      .where(eq(s.users.id, user.id));
    revalidatePath("/learn", "layout");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

const hour = z.number().int().min(0).max(23).nullable();
const prefsInput = z.object({
  rows: z.array(z.object({ key: z.string(), inApp: z.boolean(), email: z.boolean() })).max(20),
  quiet: z.object({ from: hour, to: hour }).refine((q) => (q.from == null) === (q.to == null), "Pick both times, or turn quiet hours off."),
});

/** "Notification settings" (Figma 1265:3647): one choice per row, saved for each event in the row. */
export async function updateTraineeNotifications(input: z.input<typeof prefsInput>): Promise<Result> {
  try {
    const user = await actionUser("trainee");
    const { rows, quiet } = prefsInput.parse(input);
    if (quiet.from != null && quiet.from === quiet.to) return { ok: false, error: "Quiet hours need different start and end times." };
    await db.transaction(async (tx) => {
      await tx.update(s.users).set({ quietFrom: quiet.from, quietTo: quiet.to, updatedAt: new Date() }).where(eq(s.users.id, user.id));
      for (const r of rows) {
        const row = TRAINEE_EVENT_ROWS.find((x) => x.key === r.key);
        if (!row) continue;
        if ("emailOnly" in row) r.inApp = false;
        for (const event of row.events) {
          await tx
            .insert(s.notificationPreferences)
            .values({ userId: user.id, event, inApp: r.inApp, email: r.email })
            .onConflictDoUpdate({ target: [s.notificationPreferences.userId, s.notificationPreferences.event], set: { inApp: r.inApp, email: r.email } });
        }
      }
    });
    revalidatePath("/learn/profile/notifications");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}
