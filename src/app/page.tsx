import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { PORTAL_HOME } from "@/auth.config";

export default async function Home() {
  const session = await auth();
  redirect(session?.user?.role ? PORTAL_HOME[session.user.role] : "/login");
}
