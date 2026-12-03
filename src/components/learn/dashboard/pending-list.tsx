"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { ChevronRight, CircleCheck } from "lucide-react";
import { CATEGORY, type Category } from "@/lib/categories";
import { EmptyState } from "@/components/ui/card";

type Row = { id: string; title: string; meta: string; category: Category; badge: ReactNode };

export function PendingList({ rows }: { rows: Row[] }) {
  const [all, setAll] = useState(false);
  if (!rows.length) return <EmptyState icon={CircleCheck} title="Nothing pending" body="You've finished everything that's open. Nice work." />;
  const shown = all ? rows : rows.slice(0, 4);
  return (
    <>
      <ul className="-mx-2 flex flex-col">
        {shown.map((r) => {
          const Icon = CATEGORY[r.category].icon;
          return (
            <li key={r.id}>
              <Link href={`/learn/item/${r.id}`} className="flex items-center gap-4 rounded-lg px-2 py-3.5 hover:bg-inset">
                <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
                  <Icon className="size-[18px]" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-body-strong font-medium text-primary">{r.title}</span>
                  <span className="block truncate text-caption text-muted">{r.meta}</span>
                </span>
                {r.badge}
                <ChevronRight className="size-4 shrink-0 text-tertiary" aria-hidden />
              </Link>
            </li>
          );
        })}
      </ul>
      {rows.length > 4 && (
        <button type="button" onClick={() => setAll((a) => !a)} className="mt-2 text-body font-semibold text-brand-600 hover:underline">
          {all ? "Show less" : `Show all (${rows.length})`}
        </button>
      )}
    </>
  );
}
