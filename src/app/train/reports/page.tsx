import type { Metadata } from "next";
import { FileBarChart } from "lucide-react";
import { ComingSoon } from "@/components/staff/coming-soon";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Reports" };

export default async function Page() {
  await requireUser("trainer");
  return <ComingSoon title="Reports" subtitle="Progress and scores for your batches." icon={FileBarChart} what="Batch reports with completion, scores and attendance, exportable as CSV." />;
}
