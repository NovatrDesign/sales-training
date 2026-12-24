import type { Metadata } from "next";
import { eq, ne } from "drizzle-orm";
import { Pencil } from "lucide-react";
import { SketchSetting } from "@/components/sketch/sketch-setting";
import { sketchOn } from "@/server/sketch";
import { PasswordCard } from "@/components/account/password-card";
import { ProfileCard } from "@/components/account/profile-card";
import { LinkButton } from "@/components/ui/button";
import { PageHeader, StatCard } from "@/components/ui/card";
import { db, schema as s } from "@/db";
import { profileData } from "@/server/profile";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Profile" };

/** Admin profile: the same layout as the trainee and trainer profiles. */
export default async function Page() {
  const user = await requireUser("admin");
  const [profile, programs, batches, trainees, departments] = await Promise.all([
    profileData(user),
    db.$count(s.programs, ne(s.programs.status, "archived")),
    db.$count(s.batches),
    db.$count(s.users, eq(s.users.role, "trainee")),
    db.$count(s.departments),
  ]);
  return (
    <>
      <PageHeader
        title="Profile"
        subtitle="Your work details and the training you look after."
        actions={
          <LinkButton href="/admin/profile/edit" variant="secondary" icon={<Pencil className="size-4" aria-hidden />}>
            Edit profile
          </LinkButton>
        }
      />
      <div className="grid gap-[26px] lg:grid-cols-[360px_minmax(0,1fr)]">
        <ProfileCard user={user} department={profile.department} />
        <div className="flex min-w-0 flex-col gap-[26px]">
          <div className="grid grid-cols-2 gap-[26px] xl:grid-cols-4">
            <StatCard label="Programs" value={programs} sub="not archived" href="/admin/programs" />
            <StatCard label="Batches" value={batches} sub="all time" href="/train/batches" />
            <StatCard label="Trainees" value={trainees} sub="with an account" href="/admin/users" />
            <StatCard label="Departments" value={departments} sub="in Novatr Learn" href="/admin/departments" />
          </div>
          <SketchSetting userId={user.id} on={await sketchOn(user.id)} />
          <PasswordCard hasPassword={!!user.passwordHash} />
        </div>
      </div>
    </>
  );
}
