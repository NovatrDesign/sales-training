import type { Metadata } from "next";
import { FolderKanban } from "lucide-react";
import { ComingSoon } from "@/components/staff/coming-soon";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Programs" };

export default async function Page() {
  await requireUser("trainer");
  return <ComingSoon title="Programs" subtitle="The programs your batches follow." icon={FolderKanban} what="Read the program structure and suggest edits to days and items." />;
}
