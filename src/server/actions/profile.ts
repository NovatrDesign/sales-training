"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema as s } from "@/db";
import { istYmd } from "@/lib/time";
import { fileUrlOwner } from "@/lib/uploads";
import { actionAnyUser } from "@/server/session";

type Result = { ok: true } | { ok: false; error: string };

const profileInput = z.object({
  firstName: z.string().trim().min(1, "Enter your first name.").max(60),
  lastName: z.string().trim().max(60),
  designation: z.string().trim().max(80, "Keep the designation under 80 characters."),
  teamId: z.string().uuid().nullable(),
  joinedOn: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a joining date.")
    .nullable(),
  location: z.string().trim().max(80),
  photoUrl: z.string().max(400).nullable(),
});
export type ProfileInput = z.input<typeof profileInput>;

/**
 * "Edit profile", the same for trainees, trainers and admins. Email and department are set by
 * L&D and can't be changed here; the team has to be one of the department's teams.
 */
export async function updateProfile(input: ProfileInput): Promise<Result> {
  try {
    const user = await actionAnyUser();
    const d = profileInput.parse(input);
    if (d.photoUrl && d.photoUrl !== user.photoUrl && (fileUrlOwner(d.photoUrl) !== user.id || !/\/photos\//.test(d.photoUrl))) throw new Error("Upload the photo again.");
    if (d.teamId) {
      const team = user.departmentId ? await db.query.teams.findFirst({ where: and(eq(s.teams.id, d.teamId), eq(s.teams.departmentId, user.departmentId)) }) : null;
      if (!team) throw new Error("Pick one of your department's teams.");
    }
    if (d.joinedOn && (d.joinedOn > istYmd(new Date()) || d.joinedOn < "1950-01-01")) throw new Error("The joining date can't be in the future.");
    await db
      .update(s.users)
      .set({
        firstName: d.firstName,
        lastName: d.lastName,
        jobTitle: d.designation || null,
        teamId: d.teamId,
        joinedCompanyOn: d.joinedOn,
        location: d.location || null,
        photoUrl: d.photoUrl,
        updatedAt: new Date(),
      })
      .where(eq(s.users.id, user.id));
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof z.ZodError ? e.issues[0]!.message : (e as Error).message };
  }
}
