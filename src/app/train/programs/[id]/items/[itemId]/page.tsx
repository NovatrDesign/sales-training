import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ItemEditorPage } from "../editor-page";
import { trainerProgramIds } from "@/server/programs";
import { requireUser } from "@/server/session";
import { itemEditorData } from "@/server/item-editor-data";

export const metadata: Metadata = { title: "Edit item" };

const isUuid = (v: string) => /^[0-9a-f-]{36}$/i.test(v);

export default async function EditItem({ params }: { params: Promise<{ id: string; itemId: string }> }) {
  const user = await requireUser("trainer");
  const { id, itemId } = await params;
  if (!isUuid(id) || !isUuid(itemId) || !(await trainerProgramIds(user.id)).includes(id)) notFound();
  const data = await itemEditorData(id, itemId, null);
  if (!data?.initial || !data.activity) notFound();
  return (
    <ItemEditorPage
      programId={id}
      blobEnabled={!!process.env.BLOB_READ_WRITE_TOKEN}
      data={{ c: { program: { id, name: data.c.program.name, passMark: data.c.program.passMark, unitName: data.c.program.unitName }, version: { status: data.c.version.status } }, days: data.days, activity: data.activity, initial: data.initial }}
    />
  );
}
