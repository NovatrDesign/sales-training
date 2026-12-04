import { AppShell } from "@/components/shell/app-shell";
import { ScopeChip } from "@/components/shell/scope-chip";
import type { SerializableNav } from "@/components/shell/sidebar";
import { requireUser } from "@/server/session";
import { waitingApprovalCount } from "@/server/admin-programs";
import { adminQueueCount } from "@/server/staff";

export default async function Layout({ children }: { children: React.ReactNode }) {
  const user = await requireUser("admin");
  const [queue, waiting] = await Promise.all([adminQueueCount(), waitingApprovalCount()]);
  const nav: SerializableNav = [
    {
      items: [
        { label: "Dashboard", href: "/admin", icon: "home", exact: true },
        { label: "Reports", href: "/admin/reports", icon: "reports" },
      ],
    },
    {
      label: "Organisation",
      items: [
        { label: "Departments", href: "/admin/departments", icon: "departments" },
        { label: "Users and roles", href: "/admin/users", icon: "roles", also: ["/admin/roles"] },
      ],
    },
    { label: "Content", items: [{ label: "Programs", href: "/admin/programs", icon: "programs", badge: waiting || undefined }] },
    { label: "Help", items: [{ label: "Queries", href: "/admin/queries", icon: "message", badge: queue || undefined }] },
    {
      label: "Governance",
      items: [
        { label: "Audit log", href: "/admin/audit", icon: "audit" },
        { label: "Settings", href: "/admin/settings", icon: "settings" },
      ],
    },
    { label: "Account", items: [{ label: "Profile", href: "/admin/profile", icon: "user" }] },
  ];
  return (
    <AppShell portal="admin" user={user} nav={nav} scope={<ScopeChip role="Admin" label="All departments" />}>
      {children}
    </AppShell>
  );
}
