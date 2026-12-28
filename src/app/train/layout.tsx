import { eq } from "drizzle-orm";
import { AppShell } from "@/components/shell/app-shell";
import { ScopeChip } from "@/components/shell/scope-chip";
import type { SerializableNav } from "@/components/shell/sidebar";
import { db, schema as s } from "@/db";
import { AdminShell } from "@/components/shell/admin-shell";
import { libraryOn } from "@/server/resources";
import { requireStaff } from "@/server/session";
import { openQueryCount, trainerBatches } from "@/server/staff";

export default async function Layout({ children }: { children: React.ReactNode }) {
  // admins build programs and make batches here too, inside their own shell (pages check access)
  const user = await requireStaff();
  if (user.role === "admin") return <AdminShell user={user}>{children}</AdminShell>;
  const [batches, openQueries, dept, library] = await Promise.all([
    trainerBatches(user.id),
    openQueryCount(user.id),
    user.departmentId ? db.query.departments.findFirst({ where: eq(s.departments.id, user.departmentId) }) : null,
    libraryOn(),
  ]);
  const nav: SerializableNav = [
    {
      items: [
        { label: "Dashboard", href: "/train", icon: "home", exact: true },
        { label: "Reports", href: "/train/reports", icon: "reports" },
      ],
    },
    {
      label: "People",
      items: [
        { label: "Batches", href: "/train/batches", icon: "batches" },
        { label: "Trainees", href: "/train/trainees", icon: "users" },
      ],
    },
    {
      label: "Content",
      items: [
        { label: "Programs", href: "/train/programs", icon: "programs" },
        { label: "Ratings", href: "/train/ratings", icon: "ratings" },
        ...(library ? [{ label: "Resource library", href: "/train/resources", icon: "library" }] : []),
      ],
    },
    {
      label: "Help",
      items: [
        { label: "Queries", href: "/train/queries", icon: "message", badge: openQueries || undefined },
        { label: "Announcements", href: "/train/announcements", icon: "announcements" },
      ],
    },
    {
      label: "Account",
      items: [
        { label: "Profile", href: "/train/profile", icon: "user" },
        { label: "Settings", href: "/train/settings", icon: "settings" },
      ],
    },
  ];
  const scope = [dept?.name, `${batches.length} ${batches.length === 1 ? "batch" : "batches"}`].filter(Boolean).join(" · ");
  return (
    <AppShell portal="trainer" user={user} nav={nav} scope={<ScopeChip role="Trainer" label={scope} />}>
      {children}
    </AppShell>
  );
}
