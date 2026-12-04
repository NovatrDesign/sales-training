import type { Metadata } from "next";
import { QueriesView, type Filter } from "@/components/staff/queries-view";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Queries" };

export default async function TrainerQueries({ params, searchParams }: { params: Promise<{ id?: string[] }>; searchParams: Promise<{ filter?: string }> }) {
  const user = await requireUser("trainer");
  const raw = (await searchParams).filter;
  const filter: Filter = raw === "answered" || raw === "all" ? raw : "open";
  return <QueriesView user={user} portal="trainer" selectedId={(await params).id?.[0]} filter={filter} />;
}
