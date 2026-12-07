import type { Metadata } from "next";
import { StudioView } from "@/components/learn/studio/studio-view";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Training Studio" };

/** Training Studio, opened at the trainee's current unit. */
export default async function StudioOverview() {
  const user = await requireUser("trainee");
  return <StudioView userId={user.id} selected="current" />;
}
