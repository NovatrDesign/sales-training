import "server-only";
import { cache } from "react";
import { db, schema as s } from "@/db";
import { z } from "zod";
import { ESCALATE_OPTIONS, ORG_DEFAULTS, SESSION_OPTIONS, type OrgSettings } from "@/lib/org-settings";

const oneOf = <T extends readonly number[]>(xs: T) => z.number().refine((n): n is T[number] => xs.includes(n));

export const orgSettingsSchema = z.object({
  defaultPassMark: z.number().int().min(40).max(100),
  escalateAfterHours: oneOf(ESCALATE_OPTIONS),
  passwordSignIn: z.boolean(),
  sessionDays: oneOf(SESSION_OPTIONS),
});

/** Current settings, falling back to the default for anything never saved or no longer valid. */
export const getOrgSettings = cache(async (): Promise<OrgSettings> => {
  const rows = await db.select().from(s.orgSettings);
  const out: Record<string, unknown> = { ...ORG_DEFAULTS };
  const shape = orgSettingsSchema.shape;
  for (const r of rows) {
    const field = shape[r.key as keyof typeof shape];
    if (field && field.safeParse(r.value).success) out[r.key] = r.value;
  }
  return out as OrgSettings;
});

/** Whether Google sign-in can work: both OAuth values are set. */
export const googleConfigured = () => !!(process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET);
