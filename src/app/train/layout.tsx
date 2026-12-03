import { AppShell } from "@/components/shell/app-shell";
import type { SerializableNav } from "@/components/shell/sidebar";
import { requireUser } from "@/server/session";

/** Phase 2 placeholder: the Trainer portal shell in its own theme, so routing and sign-in can be tested end to end. */
export default async function Layout({ children }: { children: React.ReactNode }) {
  const user = await requireUser("trainer");
  const nav: SerializableNav = [
    { items: [{ label: "Home", href: "/train", icon: "home", exact: true }] },
    { label: "Account", items: [{ label: "Profile", href: "/train/profile", icon: "user" }] },
  ];
  return (
    <AppShell portal="trainer" user={user} nav={nav} scope={null}>
      {children}
    </AppShell>
  );
}
