import type { Metadata } from "next";
import { Megaphone } from "lucide-react";
import { AnnouncementList } from "@/components/learn/announcements";
import { Card, EmptyState, PageHeader } from "@/components/ui/card";
import { announcementsFor } from "@/server/announcements";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Announcements" };

export default async function AnnouncementsPage() {
  const user = await requireUser("trainee");
  const items = await announcementsFor(user.id);
  return (
    <>
      <PageHeader title="Announcements" subtitle="News from your training team." />
      <Card>{items.length ? <AnnouncementList items={items} /> : <EmptyState icon={Megaphone} sketch="peek" title="No announcements yet" body="News from your training team shows here and on your Dashboard." />}</Card>
    </>
  );
}
