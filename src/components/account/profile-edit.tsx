import { and, isNotNull, ne } from "drizzle-orm";
import { ProfileForm } from "@/components/account/profile-form";
import { db, schema as s } from "@/db";
import { istYmd } from "@/lib/time";
import { profileData } from "@/server/profile";

/** The "Edit profile" page for any role. `extraLocked`: role-specific read-only rows (e.g. current batch). */
export async function ProfileEdit({ user, base, extraLocked = [] }: { user: typeof s.users.$inferSelect; base: string; extraLocked?: { label: string; value: string }[] }) {
  const [p, locs] = await Promise.all([
    profileData(user),
    db.selectDistinct({ l: s.users.location }).from(s.users).where(and(isNotNull(s.users.location), ne(s.users.location, ""))).limit(100),
  ]);
  return (
    <ProfileForm
      base={base}
      initial={{ firstName: user.firstName, lastName: user.lastName, designation: user.jobTitle ?? "", teamId: user.teamId, joinedOn: user.joinedCompanyOn, location: user.location ?? "", photoUrl: user.photoUrl }}
      locked={[
        { label: "Email", value: user.email },
        { label: "Department", value: p.department ?? "Not set" },
        ...(user.role === "trainee" ? [{ label: "Manager", value: p.manager ?? "Not set" }] : []),
        ...extraLocked,
      ]}
      teams={p.teams}
      locations={locs.map((x) => x.l!).sort()}
      today={istYmd(new Date())}
      blobEnabled={!!process.env.BLOB_READ_WRITE_TOKEN}
    />
  );
}
