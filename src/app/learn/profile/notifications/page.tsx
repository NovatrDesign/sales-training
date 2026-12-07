import type { Metadata } from "next";
import { eq } from "drizzle-orm";
import { TraineeNotificationForm } from "@/components/learn/notification-form";
import { db, schema as s } from "@/db";
import { requireUser } from "@/server/session";
import { TRAINEE_EVENT_ROWS } from "@/server/trainee-events";

export const metadata: Metadata = { title: "Notification settings" };

export default async function Page() {
  const user = await requireUser("trainee");
  const saved = await db.query.notificationPreferences.findMany({ where: eq(s.notificationPreferences.userId, user.id) });
  const rows = TRAINEE_EVENT_ROWS.map((r) => {
    const p = saved.find((x) => x.event === r.events[0]);
    const emailOnly = "emailOnly" in r;
    return { key: r.key, label: r.label, body: r.body, emailOnly, inApp: emailOnly ? false : (p?.inApp ?? true), email: p?.email ?? r.emailDefault };
  });
  return <TraineeNotificationForm rows={rows} quiet={{ from: user.quietFrom, to: user.quietTo }} />;
}
