import type { Metadata } from "next";
import { ClipboardCheck } from "lucide-react";
import { ComingSoon } from "@/components/staff/coming-soon";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Review submissions" };

export default async function Page() {
  await requireUser("trainer");
  return <ComingSoon title="Review submissions" subtitle="Assignments and short answers waiting for you." icon={ClipboardCheck} what="Review assignments against the rubric, mark short answers and send feedback." />;
}
