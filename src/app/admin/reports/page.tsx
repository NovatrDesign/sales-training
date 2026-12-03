import type { Metadata } from "next";
import { FileBarChart } from "lucide-react";
import { ComingSoon } from "@/components/staff/coming-soon";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Reports" };

export default async function Page() {
  await requireUser("admin");
  return <ComingSoon title="Reports" subtitle="Learning across the organisation." icon={FileBarChart} what="Organisation reports by department, program and batch, exportable as CSV. The dashboard's Download report already gives a department summary." />;
}
