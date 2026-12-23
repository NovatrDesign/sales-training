import type { Metadata } from "next";
import { GuidePage } from "@/components/guide/guide-page";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Guide" };

export default async function Page() {
  await requireUser("trainer");
  return <GuidePage role="trainer" />;
}
