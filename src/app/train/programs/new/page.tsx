import type { Metadata } from "next";
import { ProgramDetailsForm } from "@/components/staff/program-details-form";
import { livePrograms } from "@/server/batch-form";
import { departmentsFor } from "@/server/programs";
import { requireStaff } from "@/server/session";

export const metadata: Metadata = { title: "New program" };

export default async function NewProgram() {
  const user = await requireStaff();
  const [departments, sources] = await Promise.all([departmentsFor(user), livePrograms()]);
  return <ProgramDetailsForm mode={{ kind: "create" }} departments={departments} sources={sources.map(({ id, name, days, items }) => ({ id, name, days, items }))} />;
}
