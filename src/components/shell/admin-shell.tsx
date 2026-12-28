import { AppShell } from "@/components/shell/app-shell";
import { ScopeChip } from "@/components/shell/scope-chip";
import type { SerializableNav } from "@/components/shell/sidebar";
import { waitingApprovalCount } from "@/server/admin-programs";
import { adminQueueCount } from "@/server/staff";
import { libraryOn } from "@/server/resources";
import type { User } from "@/db/schema";

/**
 * The admin portal's shell. Also wraps the program builder and batch pages under /train when an
 * admin opens them, so admins keep their own sidebar there.
 */
export async function AdminShell({ user, children }: { user: User; children: React.ReactNode }) {
  const [queue, waiting, library] = await Promise.all([adminQueueCount(), waitingApprovalCount(), libraryOn()]);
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
    {
      label: "Content",
      items: [
        { label: "Programs", href: "/admin/programs", icon: "programs", badge: waiting || undefined, also: ["/train/programs"] },
        { label: "Ratings", href: "/train/ratings", icon: "ratings" },
        { label: "Batches", href: "/train/batches", icon: "batches" },
        ...(library ? [{ label: "Resource library", href: "/train/resources", icon: "library" }] : []),
      ],
    },
    {
      label: "Help",
      items: [
        { label: "Queries", href: "/admin/queries", icon: "message", badge: queue || undefined },
        { label: "Announcements", href: "/train/announcements", icon: "announcements" },
      ],
    },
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
