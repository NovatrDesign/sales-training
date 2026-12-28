import type { Metadata } from "next";
import { StaffAnnouncements } from "@/components/staff/announcements";
import { istYmd } from "@/lib/time";
import { batchChoices, staffAnnouncements } from "@/server/announcements";
import { emailConfigured } from "@/server/email";
import { can } from "@/server/permissions";
import { requireStaff } from "@/server/session";

export const metadata: Metadata = { title: "Announcements" };

/** Trainers and admins write announcements here. Admins open it inside their own shell. */
export default async function AnnouncementsPage() {
  const user = await requireStaff();
  const [batches, mayPost] = await Promise.all([batchChoices(user), can(user, "announcements.post")]);
  const items = await staffAnnouncements(user, batches);
  return <StaffAnnouncements items={mayPost ? items : items.map((a) => ({ ...a, canChange: false }))} batches={batches} admin={user.role === "admin"} mayPost={mayPost} emailOn={emailConfigured()} today={istYmd(new Date())} />;
}
