import type { Metadata } from "next";
import { ShieldCheck } from "lucide-react";
import { ComingSoon } from "@/components/staff/coming-soon";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Users and roles" };

export default async function Page() {
  await requireUser("admin");
  return <ComingSoon title="Users and roles" subtitle="People, invites and permissions." icon={ShieldCheck} what="Invite people, bulk import from CSV, change roles and edit what each role can do." />;
}
