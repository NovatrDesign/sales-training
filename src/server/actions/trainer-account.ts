"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema as s } from "@/db";
import { fileUrlOwner } from "@/lib/uploads";
import { audit } from "@/server/audit";
import { actionUser } from "@/server/session";
import { TRAINER_EVENTS } from "@/server/trainer-events";

type Result = { ok: true } | { ok: false; error: string };
const fail = (e: unknown): Result => ({ ok: false, error: e instanceof z.ZodError ? e.issues[0]!.message : (e as Error).message });

const profileInput = z.object({
  firstName: z.string().trim().min(1, "Enter your first name.").max(60),
  lastName: z.string().trim().max(60),
  jobTitle: z.string().trim().max(80),
  phone: z
    .string()
    .trim()
    .max(20)
    .refine((v) => !v || /^\+?[0-9 ()-]{7,20}$/.test(v), "Enter a phone number like +91 98765 43210."),
  bio: z.string().trim().max(600, "Keep the bio under 600 characters."),
  photoUrl: z.string().max(400).nullable(),
  topics: z.array(z.string().trim().min(2, "Topics need at least 2 characters.").max(40, "Keep topics under 40 characters.")).max(12, "Add at most 12 topics."),
  takingQueries: z.boolean(),
  replyWithinHours: z.union([z.literal(4), z.literal(8), z.literal(24), z.literal(48)]),
  outOfOfficeUntil: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable(),
});
export type TrainerProfileInput = z.input<typeof profileInput>;

/** "Edit profile" (Figma 1269:3048). Email comes from the account and can't be changed here. */
export async function updateTrainerProfile(input: TrainerProfileInput): Promise<Result> {
  try {
    const user = await actionUser("trainer");
    const d = profileInput.parse(input);
    // a photo must be the trainer's own upload in the photos folder
    if (d.photoUrl && d.photoUrl !== user.photoUrl && (fileUrlOwner(d.photoUrl) !== user.id || !/\/photos\//.test(d.photoUrl))) throw new Error("Upload the photo again.");
    const topics = [...new Map(d.topics.map((t) => [t.toLowerCase(), t])).values()];
    await db
      .update(s.users)
      .set({
        firstName: d.firstName,
        lastName: d.lastName,
        jobTitle: d.jobTitle || null,
        phone: d.phone || null,
        bio: d.bio || null,
        photoUrl: d.photoUrl,
        topics,
        takingQueries: d.takingQueries,
        replyWithinHours: d.replyWithinHours,
        outOfOfficeUntil: d.outOfOfficeUntil,
        updatedAt: new Date(),
      })
      .where(eq(s.users.id, user.id));
    if (user.takingQueries !== d.takingQueries || user.outOfOfficeUntil !== d.outOfOfficeUntil)
      await audit({ actorId: user.id, action: "trainer.availability", targetType: "user", targetId: user.id, before: { takingQueries: user.takingQueries, outOfOfficeUntil: user.outOfOfficeUntil }, after: { takingQueries: d.takingQueries, outOfOfficeUntil: d.outOfOfficeUntil } });
    revalidatePath("/train", "layout");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

const settingsInput = z.object({
  prefs: z.array(z.object({ event: z.string(), inApp: z.boolean(), email: z.boolean() })).max(20),
  defaultPassMark: z.number().int().min(40).max(100).nullable(),
});
export type TrainerSettingsInput = z.input<typeof settingsInput>;

/** Settings (Figma 1244:7705): notification choices per event and the default pass mark. */
export async function updateTrainerSettings(input: TrainerSettingsInput): Promise<Result> {
  try {
    const user = await actionUser("trainer");
    const d = settingsInput.parse(input);
    const known = new Set<string>(TRAINER_EVENTS.map((e) => e.event));
    const prefs = d.prefs.filter((p) => known.has(p.event));
    const emailOnly = new Set<string>(TRAINER_EVENTS.filter((e) => "emailOnly" in e).map((e) => e.event));
    await db.transaction(async (tx) => {
      for (const p of prefs) {
        await tx
          .insert(s.notificationPreferences)
          .values({ userId: user.id, event: p.event, inApp: emailOnly.has(p.event) ? false : p.inApp, email: p.email })
          .onConflictDoUpdate({ target: [s.notificationPreferences.userId, s.notificationPreferences.event], set: { inApp: emailOnly.has(p.event) ? false : p.inApp, email: p.email } });
      }
      await tx.update(s.users).set({ defaultPassMark: d.defaultPassMark, updatedAt: new Date() }).where(eq(s.users.id, user.id));
    });
    revalidatePath("/train/settings");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}
