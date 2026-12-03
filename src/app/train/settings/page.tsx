import type { Metadata } from "next";
import { Settings } from "lucide-react";
import { ComingSoon } from "@/components/staff/coming-soon";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Settings" };

export default async function Page() {
  await requireUser("trainer");
  return <ComingSoon title="Settings" subtitle="Your availability and notifications." icon={Settings} what="Out of office, reply-time promise and notification preferences." />;
}
