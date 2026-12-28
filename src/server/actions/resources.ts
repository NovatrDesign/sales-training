"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema as s } from "@/db";
import { resourceInput, type ResourceInput } from "@/lib/resource-input";
import { mayChangeResource, tidyCategory, webLink } from "@/lib/resources";
import { fileUrlOwner } from "@/lib/uploads";
import { batchChoices } from "@/server/announcements";
import { audit } from "@/server/audit";
import { requirePermission } from "@/server/permissions";
import { libraryOn, loadResource, openable } from "@/server/resources";
import { actionAnyUser } from "@/server/session";

type Result = { ok: true } | { ok: false; error: string; field?: string };
const uuid = z.string().uuid();

async function contributor() {
  const user = await actionAnyUser();
  if (user.role !== "admin" && user.role !== "trainer") throw new Error("Not allowed");
  await requirePermission(user, "resources.add");
  if (!(await libraryOn())) throw new Error("The resource library is turned off in Settings.");
  return user;
}

/** Add a file or link (`id` null) or change one. A new file or link counts as an update; a new name doesn't. */
export async function saveResource(id: string | null, raw: ResourceInput): Promise<Result> {
  try {
    const user = await contributor();
    const parsed = resourceInput.safeParse(raw);
    if (!parsed.success) return { ok: false, error: parsed.error.issues[0]!.message, field: String(parsed.error.issues[0]!.path[0] ?? "") };
    const d = parsed.data;
    const old = id ? await loadResource(uuid.parse(id)) : null;
    if (id && !old) return { ok: false, error: "This was already removed from the library." };
    if (old && !mayChangeResource(user, old)) return { ok: false, error: "You can only change what you added." };

    const fileUrl = d.source === "file" ? d.fileUrl : null;
    const linkUrl = d.source === "link" ? webLink(d.linkUrl) : null;
    if (fileUrl && fileUrl !== old?.fileUrl && fileUrlOwner(fileUrl) !== user.id) return { ok: false, error: "Upload the file again.", field: "fileUrl" };
    const batchIds = d.audience === "batches" ? [...new Set(d.batchIds)] : [];
    const allowed = new Set([...(await batchChoices(user)).map((b) => b.id), ...(old?.batchIds ?? [])]);
    if (batchIds.some((b) => !allowed.has(b))) return { ok: false, error: user.role === "admin" ? "One of those batches was deleted. Refresh the page." : "You can only choose your own batches.", field: "batchIds" };

    const used = await db.selectDistinct({ category: s.resources.category }).from(s.resources);
    const category = tidyCategory(d.category, used.map((u) => u.category));
    const now = new Date();
    const changed = !old || old.fileUrl !== fileUrl || old.linkUrl !== linkUrl;
    const row = { title: d.title, description: d.description, category, fileUrl, fileName: fileUrl ? d.fileName || null : null, linkUrl, audience: d.audience, allowDownload: !!fileUrl && d.allowDownload, updatedAt: now, ...(changed && { contentAt: now }) };
    const saved = await db.transaction(async (tx) => {
      let key = old?.id;
      if (key) await tx.update(s.resources).set(row).where(eq(s.resources.id, key));
      else key = (await tx.insert(s.resources).values({ ...row, authorId: user.id }).returning({ id: s.resources.id }))[0]!.id;
      await tx.delete(s.resourceBatches).where(eq(s.resourceBatches.resourceId, key));
      if (batchIds.length) await tx.insert(s.resourceBatches).values(batchIds.map((batchId) => ({ resourceId: key!, batchId })));
      return key;
    });
    await audit({ actorId: user.id, action: old ? "resource.update" : "resource.create", targetType: "resource", targetId: saved, after: { name: d.title, category, audience: d.audience, allowDownload: row.allowDownload, batchIds, fileName: row.fileName, linkUrl } });
    revalidatePath("/train/resources");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/** Sent once the Undo time is over (server/actions/undoable.ts). The stored file stays in storage, but nobody can open it from here. */
export async function deleteResource(id: string): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const user = await contributor();
    const r = await loadResource(uuid.parse(id));
    if (!r) return { ok: true };
    if (!mayChangeResource(user, r)) return { ok: false, error: "You can only remove what you added." };
    await db.delete(s.resources).where(eq(s.resources.id, r.id));
    await audit({ actorId: user.id, action: "resource.delete", targetType: "resource", targetId: r.id, before: { name: r.title, category: r.category, fileName: r.fileName, linkUrl: r.linkUrl } });
    revalidatePath("/train/resources");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/** The bookmark on a card. */
export async function saveForLater(id: string, on: boolean): Promise<{ ok: boolean }> {
  const user = await actionAnyUser();
  const r = await openable(user, uuid.parse(id));
  if (!r) return { ok: false };
  if (on) await db.insert(s.resourceSaves).values({ resourceId: r.id, userId: user.id }).onConflictDoNothing();
  else await db.delete(s.resourceSaves).where(and(eq(s.resourceSaves.resourceId, r.id), eq(s.resourceSaves.userId, user.id)));
  return { ok: true };
}
