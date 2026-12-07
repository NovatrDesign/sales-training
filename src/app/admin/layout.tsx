import { AdminShell } from "@/components/shell/admin-shell";
import { requireUser } from "@/server/session";

export default async function Layout({ children }: { children: React.ReactNode }) {
  const user = await requireUser("admin");
  return <AdminShell user={user}>{children}</AdminShell>;
}
