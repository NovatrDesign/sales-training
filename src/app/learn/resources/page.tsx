import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { FolderOpen } from "lucide-react";
import { Library } from "@/components/library/library";
import { Card, EmptyState, PageHeader } from "@/components/ui/card";
import { libraryFor, libraryOn } from "@/server/resources";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Resource library" };

export default async function ResourcesPage() {
  const user = await requireUser("trainee");
  if (!(await libraryOn())) redirect("/learn");
  const items = await libraryFor(user);
  return (
    <>
      <PageHeader title="Resource library" subtitle="Files and links to come back to whenever you need them." />
      {items.length ? (
        <Library items={items} />
      ) : (
        <Card>
          <EmptyState icon={FolderOpen} sketch="peek" title="Nothing here yet" body="Files and links your trainers share show up here." />
        </Card>
      )}
    </>
  );
}
