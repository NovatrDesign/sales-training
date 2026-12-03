import type { Metadata } from "next";
import { Settings } from "lucide-react";
import { ComingSoon } from "@/components/staff/coming-soon";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Settings" };

export default async function Page() {
  await requireUser("admin");
  return <ComingSoon title="Settings" subtitle="Organisation settings." icon={Settings} what="Sign-in domain, integrations (Google, video player, email) and data retention." />;
}
