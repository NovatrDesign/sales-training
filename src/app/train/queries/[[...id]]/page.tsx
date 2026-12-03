import type { Metadata } from "next";
import { MessageSquare } from "lucide-react";
import { ComingSoon } from "@/components/staff/coming-soon";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Queries" };

export default async function Page() {
  await requireUser("trainer");
  return <ComingSoon title="Queries" subtitle="Questions from your trainees." icon={MessageSquare} what="Answer trainee queries, link the relevant item and hand queries over to a co-trainer." />;
}
