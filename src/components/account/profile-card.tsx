import { Lock } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Card } from "@/components/ui/card";
import { formatYmd } from "@/lib/time";
import { ROLE_NAME } from "@/server/profile";
import { fullName } from "@/server/session";

type Person = {
  firstName: string;
  lastName: string;
  email: string;
  photoUrl: string | null;
  jobTitle: string | null;
  location: string | null;
  joinedCompanyOn: string | null;
  role: keyof typeof ROLE_NAME;
};

/**
 * The left-hand card of every profile page (trainee, trainer, admin): photo, name, designation and
 * work details. Email and department are set by L&D, so they carry a lock.
 */
export function ProfileCard({
  user,
  department,
  team,
  manager,
  extra = [],
}: {
  user: Person;
  department: string | null;
  team: string | null;
  manager?: string | null;
  /** role-specific rows, e.g. the trainee's current batch */
  extra?: [string, string][];
}) {
  const rows: [string, string, boolean][] = [
    ["Email", user.email, true],
    ["Department", department ?? "Not set", true],
    ["Team", team ?? "Not set", false],
    ["Designation", user.jobTitle || "Not set", false],
    ["Joining date", user.joinedCompanyOn ? formatYmd(user.joinedCompanyOn) : "Not set", false],
    ["Location", user.location || "Not set", false],
    ...(manager !== undefined ? ([["Manager", manager ?? "Not set", true]] as [string, string, boolean][]) : []),
    ...extra.map(([k, v]) => [k, v, false] as [string, string, boolean]),
  ];
  return (
    <Card className="self-start">
      <div className="flex flex-col items-center text-center">
        <Avatar name={fullName(user)} src={user.photoUrl} size={72} />
        <p className="mt-3 text-title-lg font-bold text-primary">{fullName(user)}</p>
        <p className="text-body text-tertiary">{user.jobTitle || ROLE_NAME[user.role]}</p>
      </div>
      <dl className="mt-6 flex flex-col gap-3.5 border-t border-divider pt-5 text-body">
        {rows.map(([k, v, locked]) => (
          <div key={k} className="grid grid-cols-[108px_minmax(0,1fr)] gap-3">
            <dt className="flex items-center gap-1 text-tertiary">
              {k}
              {locked && <Lock className="size-3 text-muted" aria-label="Set by L&D" />}
            </dt>
            <dd className="break-words font-medium text-strong">{v}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}
