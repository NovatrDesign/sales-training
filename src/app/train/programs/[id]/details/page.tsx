import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { ProgramDetailsForm } from "@/components/staff/program-details-form";
import { db, schema as s } from "@/db";
import { trainerDepartments, trainerProgramIds } from "@/server/programs";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Program details" };

export default async function ProgramDetails({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser("trainer");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id) || !(await trainerProgramIds(user.id)).includes(id)) notFound();
  const [program, departments] = await Promise.all([db.query.programs.findFirst({ where: eq(s.programs.id, id) }), trainerDepartments(user.id, user.departmentId)]);
  if (!program) notFound();
  return (
    <ProgramDetailsForm
      mode={{ kind: "edit", programId: id }}
      departments={departments}
      initial={{ name: program.name, description: program.description ?? "", passMark: program.passMark, departmentIds: program.audienceDepartmentIds, unitName: program.unitName, openRule: program.openRule }}
    />
  );
}
