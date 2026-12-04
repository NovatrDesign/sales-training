import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProgramPreview } from "@/components/staff/program-preview";
import { trainerProgramIds } from "@/server/programs";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Preview" };

export default async function PreviewPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ item?: string }> }) {
  const user = await requireUser("trainer");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id) || !(await trainerProgramIds(user.id)).includes(id)) notFound();
  return <ProgramPreview id={id} want={(await searchParams).item} base="/train/programs" canEdit />;
}
