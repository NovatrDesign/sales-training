import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ResourcePage } from "@/components/library/resource-page";
import { openable } from "@/server/resources";
import { requireStaff } from "@/server/session";

export const metadata: Metadata = { title: "Resource library" };

export default async function OneResource({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireStaff();
  const { id } = await params;
  const r = /^[0-9a-f-]{36}$/i.test(id) ? await openable(user, id) : null;
  if (!r) notFound();
  return <ResourcePage r={r} user={user} back="/train/resources" />;
}
