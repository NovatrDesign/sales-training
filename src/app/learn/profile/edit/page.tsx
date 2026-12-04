import type { Metadata } from "next";
import { and, eq, isNotNull, ne } from "drizzle-orm";
import { TraineeProfileForm } from "@/components/learn/profile-form";
import { db, schema as s } from "@/db";
import { getTraineeEnrolments } from "@/server/learning";
import { fullName, requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Edit profile" };

export default async function Page() {
  const user = await requireUser("trainee");
  const [{ active }, dept, manager, locs] = await Promise.all([
    getTraineeEnrolments(user.id),
    user.departmentId ? db.query.departments.findFirst({ where: eq(s.departments.id, user.departmentId) }) : null,
    user.managerId ? db.query.users.findFirst({ where: eq(s.users.id, user.managerId) }) : null,
    db.selectDistinct({ l: s.users.location }).from(s.users).where(and(isNotNull(s.users.location), ne(s.users.location, ""))).limit(100),
  ]);
  return (
    <TraineeProfileForm
      initial={{ firstName: user.firstName, lastName: user.lastName, phone: user.phone ?? "", location: user.location ?? "", bio: user.bio ?? "", photoUrl: user.photoUrl }}
      locked={[
        { label: "Email", value: user.email },
        { label: "Department", value: dept?.name ?? "Not set" },
        { label: "Manager", value: manager ? fullName(manager) : "Not set" },
        { label: "Current batch", value: active?.batchName ?? "None" },
      ]}
      locations={locs.map((x) => x.l!).sort()}
      blobEnabled={!!process.env.BLOB_READ_WRITE_TOKEN}
    />
  );
}
