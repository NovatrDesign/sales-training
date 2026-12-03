import type { Metadata } from "next";
import { ProfileView } from "@/components/account/profile-view";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Profile" };

export default async function Page() {
  return <ProfileView user={await requireUser("trainer")} />;
}
