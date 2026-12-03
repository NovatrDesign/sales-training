import type { Metadata } from "next";
import { FolderKanban } from "lucide-react";
import { ComingSoon } from "@/components/staff/coming-soon";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Programs" };

export default async function Page() {
  await requireUser("admin");
  return <ComingSoon title="Programs" subtitle="Every program and its versions." icon={FolderKanban} what="Build programs day by day, publish versions with a change note and assign trainers and audiences." />;
}
