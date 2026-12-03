import type { Metadata } from "next";
import { LayoutGrid } from "lucide-react";
import { Card, EmptyState, PageHeader } from "@/components/ui/card";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Admin home" };

export default async function AdminHome() {
  const user = await requireUser("admin");
  return (
    <>
      <PageHeader title={`Hi ${user.firstName}`} subtitle="Programs, batches, people and reports will live here." />
      <Card>
        <EmptyState icon={LayoutGrid} title="The admin portal is coming in Phase 2" body="Program builder, batch setup, user management, the unassigned query queue and reports arrive in the next release." />
      </Card>
    </>
  );
}
