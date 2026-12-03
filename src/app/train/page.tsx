import type { Metadata } from "next";
import { ClipboardCheck } from "lucide-react";
import { Card, EmptyState, PageHeader } from "@/components/ui/card";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Trainer home" };

export default async function TrainerHome() {
  const user = await requireUser("trainer");
  return (
    <>
      <PageHeader title={`Hi ${user.firstName}`} subtitle="Your batches, review queue and queries will live here." />
      <Card>
        <EmptyState icon={ClipboardCheck} title="The trainer portal is coming in Phase 2" body="Reviewing submissions, marking short answers, answering queries and taking attendance arrive in the next release." />
      </Card>
    </>
  );
}
