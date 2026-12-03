import type { Metadata } from "next";
import { Users } from "lucide-react";
import { ComingSoon } from "@/components/staff/coming-soon";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Trainees" };

export default async function Page() {
  await requireUser("trainer");
  return <ComingSoon title="Trainees" subtitle="Everyone in your batches." icon={Users} what="A searchable list of your trainees and a profile for each, with progress, scores and retraining plans." />;
}
