import type { Metadata } from "next";
import { ProfileEdit } from "@/components/account/profile-edit";
import { getTraineeEnrolments } from "@/server/learning";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Edit profile" };

export default async function Page() {
  const user = await requireUser("trainee");
  const { active } = await getTraineeEnrolments(user.id);
  return <ProfileEdit user={user} base="/learn/profile" extraLocked={[{ label: "Current batch", value: active?.batchName ?? "None" }]} />;
}
