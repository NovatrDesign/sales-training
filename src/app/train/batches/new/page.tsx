import type { Metadata } from "next";
import { CreateBatchForm } from "@/components/staff/batch-forms";
import { db, schema as s } from "@/db";
import { istYmd } from "@/lib/time";
import { emailConfigured } from "@/server/email";
import { livePrograms, traineePool } from "@/server/batch-form";
import { can } from "@/server/permissions";
import { requireStaff } from "@/server/session";
import { trainerOptions } from "@/server/admin-programs";

export const metadata: Metadata = { title: "Create a batch" };

export default async function NewBatch({ searchParams }: { searchParams: Promise<{ program?: string }> }) {
  const { program } = await searchParams;
  const user = await requireStaff();
  const isAdmin = user.role === "admin";
  const [programs, departments, pool, trainers, anyDept] = await Promise.all([
    livePrograms(),
    db.query.departments.findMany({ orderBy: s.departments.name, columns: { id: true, name: true } }),
    traineePool(user),
    // an admin picks who runs the batch
    isAdmin ? trainerOptions() : null,
    can(user, "trainees.other_departments"),
  ]);
  const dept = departments.find((d) => d.id === user.departmentId)?.name;
  return (
    <CreateBatchForm
      emailOn={emailConfigured()}
      programs={programs}
      defaultProgramId={programs.find((p) => p.id === program)?.id}
      departments={departments}
      pool={pool}
      trainers={trainers}
      trainerName={`${user.firstName} ${user.lastName.slice(0, 1)}.`.trim()}
      defaultDepartmentId={user.departmentId}
      poolLimit={anyDept ? null : dept ? `in ${dept} or with no department` : "with no department, as you aren't in one yourself"}
      today={istYmd(new Date())}
    />
  );
}
