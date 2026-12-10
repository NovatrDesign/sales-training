import type { Metadata } from "next";
import { ProfileEdit } from "@/components/account/profile-edit";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Edit profile" };

export default async function Page() {
  return <ProfileEdit user={await requireUser("trainer")} base="/train/profile" />;
}
