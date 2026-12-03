import type { LucideIcon } from "lucide-react";
import { Card, EmptyState, PageHeader } from "@/components/ui/card";

/** Placeholder for a menu page that arrives in a later phase, so every link in the sidebar works. */
export function ComingSoon({ title, subtitle, icon, what }: { title: string; subtitle: string; icon: LucideIcon; what: string }) {
  return (
    <>
      <PageHeader title={title} subtitle={subtitle} />
      <Card>
        <EmptyState icon={icon} title="Coming in Phase 2" body={what} />
      </Card>
    </>
  );
}
