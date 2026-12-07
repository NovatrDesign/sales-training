import type { Metadata } from "next";
import { CreateBatchForm } from "@/components/staff/batch-forms";
import { db, schema as s } from "@/db";
import { istYmd } from "@/lib/time";
import { livePrograms, traineePool } from "@/server/batch-form";
import { requireStaff } from "@/server/session";
import { trainerOptions } from "@/server/admin-programs";

export const metadata: Metadata = { title: "Create a batch" };

export default async function NewBatch() {
  const user = await requireStaff();
  const isAdmin = user.role === "admin";
  const [programs, departments, pool, trainers] = await Promise.all([
    livePrograms(),
    db.query.departments.findMany({ orderBy: s.departments.name, columns: { id: true, name: true } }),
    traineePool(user),
    // an admin picks who runs the batch
    isAdmin ? trainerOptions() : null,
  ]);
  return (
    <CreateBatchForm
      programs={programs}
      departments={departments}
      pool={pool}
      trainers={trainers}
      trainerName={`${user.firstName} ${user.lastName.slice(0, 1)}.`.trim()}
      defaultDepartmentId={user.departmentId}
      today={istYmd(new Date())}
    />
  );
}
