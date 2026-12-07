import type { Metadata } from "next";
import { CreateBatchForm } from "@/components/staff/batch-forms";
import { db, schema as s } from "@/db";
import { istYmd } from "@/lib/time";
import { livePrograms, traineePool } from "@/server/batch-form";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Create a batch" };

export default async function NewBatch() {
  const user = await requireUser("trainer");
  const [programs, departments, pool] = await Promise.all([
    livePrograms(),
    db.query.departments.findMany({ orderBy: s.departments.name, columns: { id: true, name: true } }),
    traineePool(user),
  ]);
  return (
    <CreateBatchForm
      programs={programs}
      departments={departments}
      pool={pool}
      trainerName={`${user.firstName} ${user.lastName.slice(0, 1)}.`.trim()}
      defaultDepartmentId={user.departmentId}
      today={istYmd(new Date())}
    />
  );
}
