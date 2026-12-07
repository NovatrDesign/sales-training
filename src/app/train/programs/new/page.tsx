import type { Metadata } from "next";
import { ProgramDetailsForm } from "@/components/staff/program-details-form";
import { livePrograms } from "@/server/batch-form";
import { trainerDepartments } from "@/server/programs";
import { getOrgSettings } from "@/server/org-settings";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "New program" };

export default async function NewProgram() {
  const user = await requireUser("trainer");
  const [departments, sources] = await Promise.all([trainerDepartments(user.id, user.departmentId), livePrograms()]);
  return <ProgramDetailsForm mode={{ kind: "create" }} defaultPassMark={user.defaultPassMark ?? (await getOrgSettings()).defaultPassMark} departments={departments} sources={sources.map(({ id, name, days, items }) => ({ id, name, days, items }))} />;
}
