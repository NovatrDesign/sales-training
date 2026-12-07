"use server";

import { revalidatePath } from "next/cache";
import { db, schema as s } from "@/db";
import { audit } from "@/server/audit";
import { getOrgSettings, googleConfigured, orgSettingsSchema } from "@/server/org-settings";
import { actionUser } from "@/server/session";

type Result = { ok: true } | { ok: false; error: string };

/** Save any of the organisation settings. Only changed values are written and audited. */
export async function saveOrgSettings(input: unknown): Promise<Result> {
  const admin = await actionUser("admin");
  const parsed = orgSettingsSchema.partial().safeParse(input);
  if (!parsed.success) return { ok: false, error: "Some of those values aren't allowed. Refresh and try again." };
  const current = await getOrgSettings();
  const changes = Object.entries(parsed.data).filter(([k, v]) => v !== undefined && current[k as keyof typeof current] !== v) as [string, unknown][];
  if (!changes.length) return { ok: true };
  if (parsed.data.passwordSignIn === false && !googleConfigured())
    return { ok: false, error: "Google sign-in isn't set up, so turning off passwords would lock everyone out. Set up Google sign-in first." };

  const now = new Date();
  for (const [key, value] of changes)
    await db
      .insert(s.orgSettings)
      .values({ key, value, updatedBy: admin.id, updatedAt: now })
      .onConflictDoUpdate({ target: s.orgSettings.key, set: { value, updatedBy: admin.id, updatedAt: now } });
  await audit({
    actorId: admin.id,
    action: "settings.update",
    targetType: "settings",
    targetId: null,
    before: Object.fromEntries(changes.map(([k]) => [k, current[k as keyof typeof current]])),
    after: Object.fromEntries(changes),
  });
  revalidatePath("/admin/settings", "layout");
  revalidatePath("/admin/queries", "layout");
  revalidatePath("/admin", "layout");
  revalidatePath("/login");
  return { ok: true };
}
