"use client";

import Link from "next/link";
import { ItemEditor, type EditorValue } from "@/components/staff/item-editor";
import { TYPE_LABEL } from "@/lib/categories";

type Data = {
  c: { program: { id: string; name: string; passMark: number; unitName: string }; version: { status: string } };
  days: { id: string; label: string; order: number }[];
  activity: { id: string; title: string; type: keyof typeof TYPE_LABEL; typeIndex: number; dayOrder: number } | null;
  initial: EditorValue | null;
};

export function ItemEditorPage({ programId, data, blobEnabled = false }: { programId: string; data: Data; blobEnabled?: boolean }) {
  const a = data.activity;
  const label = a ? `${TYPE_LABEL[a.type === "reading" ? "lecture" : a.type]} ${a.typeIndex}` : null;
  return (
    <ItemEditor
      programId={programId}
      activityId={a?.id ?? null}
      days={data.days}
      initial={data.initial!}
      passMark={data.c.program.passMark}
      unit={data.c.program.unitName}
      blobEnabled={blobEnabled}
      header={(actions) => (
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <nav aria-label="Breadcrumb" className="mb-2 flex flex-wrap items-center gap-1.5 text-body text-muted">
              <Link href="/train/programs" className="hover:text-brand-600 hover:underline">
                Programs
              </Link>
              <span aria-hidden>/</span>
              <Link href={`/train/programs/${programId}${a ? `?day=${a.dayOrder}` : ""}`} className="hover:text-brand-600 hover:underline">
                {data.c.program.name}
              </Link>
              <span aria-hidden>/</span>
              <span className="font-semibold text-primary">{label ?? "New item"}</span>
            </nav>
            <h1 className="text-[26px] font-bold leading-[1.2] text-primary">{a ? `${label} · ${a.title}` : "Add an activity"}</h1>
            <p className="mt-2 text-body-strong font-normal text-muted">
              {data.c.program.name}
              {data.c.version.status === "draft" ? " · changes go into the draft until you publish" : " · saving starts a draft; running batches aren't affected"}
            </p>
          </div>
          <div className="flex items-center gap-3">{actions}</div>
        </div>
      )}
    />
  );
}
