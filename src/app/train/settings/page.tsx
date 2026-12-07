import type { Metadata } from "next";
import { eq } from "drizzle-orm";
import { TrainerSettingsForm } from "@/components/staff/trainer-settings-form";
import { db, schema as s } from "@/db";
import { getOrgSettings } from "@/server/org-settings";
import { requireUser } from "@/server/session";
import { TRAINER_EVENTS } from "@/server/trainer-events";

export const metadata: Metadata = { title: "Settings" };

export default async function Page() {
  const user = await requireUser("trainer");
  const saved = await db.query.notificationPreferences.findMany({ where: eq(s.notificationPreferences.userId, user.id) });
  const prefs = TRAINER_EVENTS.map((e) => {
    const p = saved.find((x) => x.event === e.event);
    const emailOnly = "emailOnly" in e;
    return { event: e.event, label: e.label, body: e.body, emailOnly, inApp: emailOnly ? false : (p?.inApp ?? true), email: p?.email ?? e.emailDefault };
  });
  const h = user.replyWithinHours;
  const reply = !user.takingQueries ? "You're not taking new queries right now" : `Trainees see “usually replies within ${h >= 24 ? `${Math.round(h / 24)} working day${h >= 48 ? "s" : ""}` : `${h} working hours`}”`;
  return <TrainerSettingsForm prefs={prefs} defaultPassMark={user.defaultPassMark} companyPassMark={(await getOrgSettings()).defaultPassMark} reply={reply} />;
}
