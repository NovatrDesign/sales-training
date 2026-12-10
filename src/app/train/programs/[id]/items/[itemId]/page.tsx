import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ItemEditorPage } from "../editor-page";
import { programIdsFor } from "@/server/programs";
import { requireStaff } from "@/server/session";
import { itemEditorData } from "@/server/item-editor-data";
import { itemRatingsAllVersions } from "@/server/ratings";
import { redirectIfDeleted } from "@/server/deleted";

export const metadata: Metadata = { title: "Edit item" };

const isUuid = (v: string) => /^[0-9a-f-]{36}$/i.test(v);

export default async function EditItem({ params }: { params: Promise<{ id: string; itemId: string }> }) {
  const user = await requireStaff();
  const { id, itemId } = await params;
  if (!isUuid(id) || !isUuid(itemId)) notFound();
  if (!(await programIdsFor(user)).includes(id)) {
    await redirectIfDeleted("program", id);
    notFound();
  }
  const data = await itemEditorData(id, itemId, null);
  if (!data?.initial || !data.activity) {
    await redirectIfDeleted("item", itemId);
    notFound();
  }
  // lectures and live sessions can be rated; show what trainees said across every version
  const ratings = data.activity.type === "lecture" || data.activity.type === "qa" ? await itemRatingsAllVersions(id, itemId) : null;
  return (
    <ItemEditorPage
      programId={id}
      ratings={ratings}
      blobEnabled={!!process.env.BLOB_READ_WRITE_TOKEN}
      data={{ c: { program: { id, name: data.c.program.name, passMark: data.c.program.passMark, unitName: data.c.program.unitName }, version: { status: data.c.version.status } }, days: data.days, activity: data.activity, initial: data.initial }}
    />
  );
}
