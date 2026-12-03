import type { Metadata } from "next";
import { ShieldCheck } from "lucide-react";
import { ComingSoon } from "@/components/staff/coming-soon";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Role permissions" };

export default async function Page() {
  await requireUser("admin");
  return <ComingSoon title="Role permissions" subtitle="What each role can do." icon={ShieldCheck} what="Turn permissions on or off for trainees, trainers and admins." />;
}
