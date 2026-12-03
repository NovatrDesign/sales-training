import type { Metadata } from "next";
import { LayoutGrid } from "lucide-react";
import { ComingSoon } from "@/components/staff/coming-soon";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Batches" };

export default async function Page() {
  await requireUser("trainer");
  return <ComingSoon title="Batches" subtitle="The batches you train." icon={LayoutGrid} what="Batch lists, each batch's roster and day-by-day progress, and creating a new batch." />;
}
