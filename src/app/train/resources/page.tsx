import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { FolderOpen } from "lucide-react";
import { ManageLibrary } from "@/components/library/manage";
import { LinkButton } from "@/components/ui/button";
import { Card, EmptyState, PageHeader } from "@/components/ui/card";
import { batchChoices } from "@/server/announcements";
import { can } from "@/server/permissions";
import { libraryOn, staffLibrary } from "@/server/resources";
import { requireStaff } from "@/server/session";

export const metadata: Metadata = { title: "Resource library" };

/** Trainers and admins manage the library here. Admins open it inside their own shell. */
export default async function ResourcesPage() {
  const user = await requireStaff();
  if (!(await libraryOn())) {
    if (user.role !== "admin") redirect("/train");
    return (
      <>
        <PageHeader title="Resource library" />
        <Card>
          <EmptyState icon={FolderOpen} title="The resource library is off" body="Turn it on in Settings to start adding files. Anything already in it is kept." action={<LinkButton href="/admin/settings">Open Settings</LinkButton>} />
        </Card>
      </>
    );
  }
  const [items, batches, mayAdd] = await Promise.all([staffLibrary(user), batchChoices(user), can(user, "resources.add")]);
  return <ManageLibrary items={items} batches={batches} mayAdd={mayAdd} blobEnabled={!!process.env.BLOB_READ_WRITE_TOKEN} />;
}
