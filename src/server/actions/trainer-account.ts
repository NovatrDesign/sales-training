"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema as s } from "@/db";
import { actionUser } from "@/server/session";
import { TRAINER_EVENTS } from "@/server/trainer-events";

type Result = { ok: true } | { ok: false; error: string };
const fail = (e: unknown): Result => ({ ok: false, error: e instanceof z.ZodError ? e.issues[0]!.message : (e as Error).message });

const settingsInput = z.object({
  prefs: z.array(z.object({ event: z.string(), inApp: z.boolean(), email: z.boolean() })).max(20),
});
export type TrainerSettingsInput = z.input<typeof settingsInput>;

/** Settings (Figma 1244:7705): notification choices per event. */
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
    });
    revalidatePath("/train/settings");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}
