import type { Metadata } from "next";
import { Building2 } from "lucide-react";
import { ComingSoon } from "@/components/staff/coming-soon";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Departments" };

export default async function Page() {
  await requireUser("admin");
  return <ComingSoon title="Departments" subtitle="Departments, teams and heads." icon={Building2} what="Create departments and teams, assign heads and see each department's learners and programs." />;
}
