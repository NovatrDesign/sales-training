import type { Metadata } from "next";
import { TrainerProfileForm } from "@/components/staff/trainer-profile-form";
import { istYmd } from "@/lib/time";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Edit profile" };

export default async function EditTrainerProfile() {
  const user = await requireUser("trainer");
  const reply = [4, 8, 24, 48].reduce((best, h) => (Math.abs(h - user.replyWithinHours) < Math.abs(best - user.replyWithinHours) ? h : best), 24);
  return (
    <TrainerProfileForm
      email={user.email}
      google={!user.passwordHash}
      blobEnabled={!!process.env.BLOB_READ_WRITE_TOKEN}
      today={istYmd(new Date())}
      initial={{
        firstName: user.firstName,
        lastName: user.lastName,
        jobTitle: user.jobTitle ?? "",
        phone: user.phone ?? "",
        bio: user.bio ?? "",
        photoUrl: user.photoUrl,
        topics: user.topics,
        takingQueries: user.takingQueries,
        replyWithinHours: reply,
        outOfOfficeUntil: user.outOfOfficeUntil,
      }}
    />
  );
}
