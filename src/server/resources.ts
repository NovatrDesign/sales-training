import "server-only";
import { cache } from "react";
import { and, count, desc, eq, exists, or, type SQL } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { isNew, mayChangeResource, needsDownload, resourceKind, type ResourceAudience, type ResourceCategory, type ResourceKind } from "@/lib/resources";
import { formatRelative } from "@/lib/time";
import { getOrgSettings } from "@/server/org-settings";

type Viewer = { id: string; role: string };

/** Staff see everything in the library; trainees what's for everyone or for a batch they're in. */
function visibleTo(user: Viewer): SQL | undefined {
  if (user.role === "admin" || user.role === "trainer") return undefined;
  return or(
    eq(s.resources.audience, "everyone"),
    and(
      eq(s.resources.audience, "batches"),
      exists(
        db
          .select({ id: s.enrolments.id })
          .from(s.resourceBatches)
          .innerJoin(s.enrolments, eq(s.enrolments.batchId, s.resourceBatches.batchId))
          .where(and(eq(s.resourceBatches.resourceId, s.resources.id), eq(s.enrolments.userId, user.id))),
      ),
    ),
  );
}

export const libraryOn = async () => (await getOrgSettings()).resourceLibrary;

/** Whether a trainee's menu shows it: switched on, with something they can open. A failure here never takes their portal down. */
export const showLibrary = cache(async (user: Viewer): Promise<boolean> => {
  try {
    if (!(await libraryOn())) return false;
    const [any] = await db.select({ id: s.resources.id }).from(s.resources).where(visibleTo(user)).limit(1);
    return !!any;
  } catch (e) {
    console.error("[resources]", e);
    return false;
  }
});

/** One resource, if this person may open it now. */
export async function openable(user: Viewer, id: string) {
  if (!(await libraryOn()) && user.role !== "admin") return null;
  const [r] = await db.select().from(s.resources).where(and(eq(s.resources.id, id), visibleTo(user))).limit(1);
  return r ?? null;
}

/** Staff can always download; trainees when it's allowed on that file. Links have nothing to download here. */
export const mayDownload = (user: Viewer, r: { fileUrl: string | null; allowDownload: boolean }) => !!r.fileUrl && (user.role !== "trainee" || r.allowDownload);

/** For the file check in src/server/files.ts: what a trainee may do with this stored file through the library. */
export async function libraryAccess(user: Viewer, fileUrl: string): Promise<"full" | "view" | null> {
  if (!(await libraryOn())) return null;
  const rows = await db.select({ allowDownload: s.resources.allowDownload }).from(s.resources).where(and(eq(s.resources.fileUrl, fileUrl), visibleTo(user)));
  if (!rows.length) return null;
  if (rows.some((r) => r.allowDownload)) return "full";
  return needsDownload(fileUrl) ? null : "view";
}

export async function recordOpen(userId: string, resourceId: string) {
  await db.insert(s.resourceOpens).values({ userId, resourceId }).onConflictDoUpdate({ target: [s.resourceOpens.resourceId, s.resourceOpens.userId], set: { openedAt: new Date() } });
}

export type LibraryItem = { id: string; title: string; description: string; category: ResourceCategory; kind: ResourceKind; /** they may keep a copy */ download: boolean; updated: string; isNew: boolean; saved: boolean };

export async function libraryFor(user: Viewer): Promise<LibraryItem[]> {
  const rows = await db
    .select({ r: s.resources, savedAt: s.resourceSaves.savedAt })
    .from(s.resources)
    .leftJoin(s.resourceSaves, and(eq(s.resourceSaves.resourceId, s.resources.id), eq(s.resourceSaves.userId, user.id)))
    .where(visibleTo(user))
    .orderBy(desc(s.resources.contentAt));
  return rows.map(({ r, savedAt }) => ({
    id: r.id,
    title: r.title,
    description: r.description,
    category: r.category,
    kind: resourceKind(r),
    download: mayDownload(user, r),
    updated: formatRelative(r.contentAt),
    isNew: isNew(r.contentAt),
    saved: !!savedAt,
  }));
}

export type StaffResource = {
  id: string;
  title: string;
  description: string;
  category: ResourceCategory;
  kind: ResourceKind;
  allowDownload: boolean;
  fileUrl: string | null;
  fileName: string | null;
  linkUrl: string | null;
  audience: ResourceAudience;
  batchIds: string[];
  /** "Everyone", "Trainers only", or the batches' names */
  who: string;
  author: string;
  updated: string;
  openedBy: number;
  canChange: boolean;
};

export async function staffLibrary(user: Viewer): Promise<StaffResource[]> {
  const [rows, targets, opens] = await Promise.all([
    db
      .select({ r: s.resources, firstName: s.users.firstName, lastName: s.users.lastName })
      .from(s.resources)
      .innerJoin(s.users, eq(s.users.id, s.resources.authorId))
      .orderBy(desc(s.resources.contentAt)),
    db.select({ id: s.resourceBatches.resourceId, batchId: s.batches.id, name: s.batches.name }).from(s.resourceBatches).innerJoin(s.batches, eq(s.batches.id, s.resourceBatches.batchId)).orderBy(s.batches.name),
    db.select({ id: s.resourceOpens.resourceId, n: count() }).from(s.resourceOpens).innerJoin(s.users, eq(s.users.id, s.resourceOpens.userId)).where(eq(s.users.role, "trainee")).groupBy(s.resourceOpens.resourceId),
  ]);
  return rows.map(({ r, firstName, lastName }) => {
    const batches = targets.filter((t) => t.id === r.id);
    return {
      id: r.id,
      title: r.title,
      description: r.description,
      category: r.category,
      kind: resourceKind(r),
      allowDownload: r.allowDownload,
      fileUrl: r.fileUrl,
      fileName: r.fileName,
      linkUrl: r.linkUrl,
      audience: r.audience,
      batchIds: batches.map((b) => b.batchId),
      who: r.audience === "everyone" ? "Everyone" : r.audience === "trainers" ? "Trainers only" : batches.map((b) => b.name).join(", ") || "No batch any more",
      author: `${firstName} ${lastName}`.trim(),
      updated: formatRelative(r.contentAt),
      openedBy: opens.find((o) => o.id === r.id)?.n ?? 0,
      canChange: mayChangeResource(user, r),
    };
  });
}

export async function loadResource(id: string) {
  const r = await db.query.resources.findFirst({ where: eq(s.resources.id, id) });
  if (!r) return null;
  const batches = await db.select({ batchId: s.resourceBatches.batchId }).from(s.resourceBatches).where(eq(s.resourceBatches.resourceId, id));
  return { ...r, batchIds: batches.map((b) => b.batchId) };
}
