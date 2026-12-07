import type { Metadata } from "next";
import { StudioView } from "@/components/learn/studio/studio-view";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Optional content" };

/** Training Studio with the program's optional items on the right. */
export default async function StudioOptional() {
  const user = await requireUser("trainee");
  return <StudioView userId={user.id} selected="optional" />;
}
