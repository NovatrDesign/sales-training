"use server";

import { z } from "zod";
import { deleteProgram } from "@/server/actions/program-delete";
import { deleteDay, deleteItem, deleteSection } from "@/server/actions/programs";
import { removeFromBatch } from "@/server/actions/batch-remove";
import { deleteDepartment, removeTeam, setProgramAudience } from "@/server/actions/departments";
import { removeProgramTrainer } from "@/server/actions/admin-programs";
import { cancelRetraining } from "@/server/actions/trainees";
import { stopReportSchedule } from "@/server/actions/report-schedules";
import { deleteResource } from "@/server/actions/resources";
import { deleteAnnouncement } from "@/server/actions/announcements";
import { deleteVideoNote } from "@/server/actions/video-notes";

/*
 * Deletes that wait for their Undo window (src/components/ui/undo.tsx). The page hides the thing
 * straight away and only sends the delete here once the window is over, so Undo never has to bring
 * anything back. Each action below still checks who may do it.
 */

const id = z.string().uuid();
const deleteOp = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("program"), programId: id }),
  z.object({ kind: z.literal("item"), programId: id, activityId: id }),
  z.object({ kind: z.literal("day"), programId: id, dayId: id }),
  z.object({ kind: z.literal("section"), programId: id, sectionId: id }),
  z.object({ kind: z.literal("department"), departmentId: id }),
  z.object({ kind: z.literal("team"), teamId: id }),
  z.object({ kind: z.literal("department-program"), departmentId: id, programId: id }),
  z.object({ kind: z.literal("program-trainer"), programId: id, userId: id }),
  z.object({ kind: z.literal("enrolment"), enrolmentId: id }),
  z.object({ kind: z.literal("retraining"), planId: id }),
  z.object({ kind: z.literal("report-schedule"), scheduleId: id }),
  z.object({ kind: z.literal("note"), noteId: id }),
  z.object({ kind: z.literal("announcement"), announcementId: id }),
  z.object({ kind: z.literal("resource"), resourceId: id }),
]);
export type DeleteOp = z.infer<typeof deleteOp>;

export async function commitDelete(raw: DeleteOp): Promise<{ ok: true } | { ok: false; error: string }> {
  const parsed = deleteOp.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "That can't be deleted." };
  const op = parsed.data;
  const r = await (async () => {
    switch (op.kind) {
      case "program":
        return deleteProgram(op.programId);
      case "item":
        return deleteItem(op.programId, op.activityId);
      case "day":
        return deleteDay(op.programId, op.dayId);
      case "section":
        return deleteSection(op.programId, op.sectionId);
      case "department":
        return deleteDepartment(op.departmentId);
      case "team":
        return removeTeam(op.teamId);
      case "department-program":
        return setProgramAudience(op.departmentId, op.programId, false);
      case "program-trainer":
        return removeProgramTrainer(op.programId, op.userId);
      case "enrolment":
        return removeFromBatch(op.enrolmentId);
      case "retraining":
        return cancelRetraining(op.planId);
      case "report-schedule":
        return stopReportSchedule(op.scheduleId);
      case "note":
        return deleteVideoNote(op.noteId);
      case "announcement":
        return deleteAnnouncement(op.announcementId);
      case "resource":
        return deleteResource(op.resourceId);
    }
  })();
  return r.ok ? { ok: true } : { ok: false, error: r.error ?? "That couldn't be deleted." };
}
