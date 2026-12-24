"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema as s } from "@/db";
import { audit } from "@/server/audit";
import { liveVersion, moveBatch, QuizOpen } from "@/server/batch-version";
import { notifyUsers } from "@/server/notify";
import { actionUser } from "@/server/session";

export type UpdateResult = { ok: true; updated: string[]; /** batches where someone is taking a quiz right now */ busy: string[] } | { ok: false; error: string };

/** Give batches the published version of their program. Admins only: publishing is theirs too. */
export async function updateBatches(batchIds: string[]): Promise<UpdateResult> {
  const updated: string[] = [];
  const busy: string[] = [];
  try {
    const admin = await actionUser("admin");
    for (const id of z.array(z.string().uuid()).max(100).parse(batchIds)) {
      const batch = await db.query.batches.findFirst({ where: eq(s.batches.id, id) });
      const version = batch && (await db.query.programVersions.findFirst({ where: eq(s.programVersions.id, batch.programVersionId) }));
      const live = version && (await liveVersion(version.programId));
      if (!batch || !version || !live || live.id === version.id) continue;
      let change: { added: number; removed: number };
      try {
        change = await moveBatch(id, live.id);
      } catch (e) {
        if (!(e instanceof QuizOpen)) throw e;
        busy.push(batch.name);
        continue;
      }
      updated.push(batch.name);
      await audit({ actorId: admin.id, action: "batch.update_version", targetType: "batch", targetId: id, before: { version: version.versionNo }, after: { version: live.versionNo, name: batch.name, ...change } });
      if (change.added) {
        const program = (await db.query.programs.findFirst({ where: eq(s.programs.id, version.programId) }))!;
        const people = await db.query.enrolments.findMany({ where: eq(s.enrolments.batchId, id), columns: { userId: true } });
        // the batch has moved whatever happens to the notification
        await notifyUsers(people.map((p) => p.userId), {
          event: "program_updated",
          title: `${program.name} has new content`,
          body: `${change.added} new ${change.added === 1 ? "activity was" : "activities were"} added. Everything you finished is kept.`,
          href: "/learn",
        }).catch((e) => console.error("[batch.update_version] notify", e));
      }
    }
    return { ok: true, updated, busy };
  } catch (e) {
    console.error("[batch.update_version]", e);
    const done = updated.length ? ` ${updated.join(", ")} did update.` : "";
    return { ok: false, error: `The batch couldn't be updated, and nothing in it changed.${done} Try again.` };
  } finally {
    if (updated.length) revalidatePath("/", "layout");
  }
}
