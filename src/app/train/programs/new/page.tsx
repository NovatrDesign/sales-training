import type { Metadata } from "next";
import { ProgramDetailsForm } from "@/components/staff/program-details-form";
import { trainerOptions } from "@/server/admin-programs";
import { livePrograms } from "@/server/batch-form";
import { departmentsFor } from "@/server/programs";
import { requireStaff } from "@/server/session";

export const metadata: Metadata = { title: "New program" };

export default async function NewProgram() {
  const user = await requireStaff();
  const [departments, sources, trainers] = await Promise.all([departmentsFor(user), livePrograms(), user.role === "admin" ? trainerOptions() : null]);
  return <ProgramDetailsForm mode={{ kind: "create" }} departments={departments} trainers={trainers ? { options: trainers, listed: [], ownerId: null } : undefined} sources={sources.map(({ id, name, days, items }) => ({ id, name, days, items }))} />;
}
