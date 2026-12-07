import type { Metadata } from "next";
import { ProgramImport } from "@/components/staff/program-import";
import { trainerDepartments } from "@/server/programs";
import { getOrgSettings } from "@/server/org-settings";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Import a program" };

export default async function ImportProgram() {
  const user = await requireUser("trainer");
  return <ProgramImport departments={await trainerDepartments(user.id, user.departmentId)} defaultPassMark={user.defaultPassMark ?? (await getOrgSettings()).defaultPassMark} />;
}
