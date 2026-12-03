import { eq } from "drizzle-orm";
import { KeyRound } from "lucide-react";
import { db, schema as s } from "@/db";
import { Avatar } from "@/components/ui/avatar";
import { Card, PageHeader } from "@/components/ui/card";
import { LinkButton } from "@/components/ui/button";
import { fullName } from "@/server/session";
import { formatDay } from "@/lib/time";

/**
 * Basic read-only profile (Phase 1). Editing photo, phone and bio, and notification preferences,
 * arrive with the Phase 2 profile screen.
 */
export async function ProfileView({ user }: { user: typeof s.users.$inferSelect }) {
  const dept = user.departmentId ? await db.query.departments.findFirst({ where: eq(s.departments.id, user.departmentId) }) : null;
  const team = user.teamId ? await db.query.teams.findFirst({ where: eq(s.teams.id, user.teamId) }) : null;
  const rows: [string, string | null | undefined][] = [
    ["Work email", user.email],
    ["Job title", user.jobTitle],
    ["Department", dept?.name],
    ["Team", team?.name],
    ["Location", user.location],
    ["Member since", formatDay(user.createdAt)],
  ];
  return (
    <>
      <PageHeader title="Profile" subtitle="Your details come from your Novatr account. Ask L&D to correct anything that's wrong." />
      <Card>
        <div className="flex flex-wrap items-center gap-5">
          <Avatar name={fullName(user)} src={user.photoUrl} size={72} />
          <div>
            <p className="text-title-lg font-bold text-primary">{fullName(user)}</p>
            <p className="text-body text-tertiary capitalize">{user.role}</p>
          </div>
        </div>
        <dl className="mt-6 grid gap-x-8 gap-y-4 border-t border-divider pt-6 sm:grid-cols-2">
          {rows.map(([k, v]) => (
            <div key={k}>
              <dt className="text-caption font-medium text-muted">{k}</dt>
              <dd className="mt-0.5 text-body-strong font-normal text-strong">{v || "Not set"}</dd>
            </div>
          ))}
        </dl>
      </Card>
      <Card title="Password">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <p className="max-w-md text-body text-secondary">
            {user.passwordHash ? "Change your password with a reset link sent to your work email." : "You sign in with Google. You can also set a password for email sign-in."}
          </p>
          <LinkButton href="/login/forgot" variant="secondary" icon={<KeyRound className="size-4" aria-hidden />}>
            {user.passwordHash ? "Send reset link" : "Set a password"}
          </LinkButton>
        </div>
      </Card>
    </>
  );
}
