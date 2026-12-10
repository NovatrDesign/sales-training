import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { ItemEditorPage } from "../editor-page";
import { programIdsFor } from "@/server/programs";
import { requireStaff } from "@/server/session";
import { itemEditorData } from "@/server/item-editor-data";
import { redirectIfDeleted } from "@/server/deleted";

export const metadata: Metadata = { title: "Add an activity" };

export default async function NewItem({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ day?: string; section?: string }> }) {
  const user = await requireStaff();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  if (!(await programIdsFor(user)).includes(id)) {
    await redirectIfDeleted("program", id);
    notFound();
  }
  const sp = await searchParams;
  const data = await itemEditorData(id, null, Number(sp.day) || null, sp.section && /^[0-9a-f-]{36}$/i.test(sp.section) ? sp.section : null);
  if (!data) notFound();
  if (!data.initial) redirect(`/train/programs/${id}`); // add a day first
  return (
    <ItemEditorPage
      programId={id}
      blobEnabled={!!process.env.BLOB_READ_WRITE_TOKEN}
      data={{ c: { program: { id, name: data.c.program.name, passMark: data.c.program.passMark, unitName: data.c.program.unitName }, version: { status: data.c.version.status } }, days: data.days, activity: data.activity, initial: data.initial }}
    />
  );
}
