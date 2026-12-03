import { AppShell } from "@/components/shell/app-shell";
import type { SerializableNav } from "@/components/shell/sidebar";
import { requireUser } from "@/server/session";

/** Phase 2 placeholder: the Admin portal shell in its own theme, so routing and sign-in can be tested end to end. */
export default async function Layout({ children }: { children: React.ReactNode }) {
  const user = await requireUser("admin");
  const nav: SerializableNav = [
    { items: [{ label: "Home", href: "/admin", icon: "home", exact: true }] },
    { label: "Account", items: [{ label: "Profile", href: "/admin/profile", icon: "user" }] },
  ];
  return (
    <AppShell portal="admin" user={user} nav={nav} scope={null}>
      {children}
    </AppShell>
  );
}
