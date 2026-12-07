import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { ItemEditorPage } from "../editor-page";
import { trainerProgramIds } from "@/server/programs";
import { requireUser } from "@/server/session";
import { itemEditorData } from "@/server/item-editor-data";

export const metadata: Metadata = { title: "Add an activity" };

export default async function NewItem({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ day?: string }> }) {
  const user = await requireUser("trainer");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id) || !(await trainerProgramIds(user.id)).includes(id)) notFound();
  const data = await itemEditorData(id, null, Number((await searchParams).day) || null);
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
