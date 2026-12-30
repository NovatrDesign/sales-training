"use client";

import { BookOpen } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Badge } from "@/components/ui/badge";
import { switchProgram } from "@/server/actions/shell";
import { cn } from "@/lib/cn";

export type ProgramCard = {
  enrolmentId: string;
  name: string;
  sub: string;
  status: "Ongoing" | "Upcoming" | "Completed" | "With your trainer";
  percent: number;
  active: boolean;
};

const TONE = { Ongoing: "brand", Upcoming: "neutral", Completed: "success", "With your trainer": "warning" } as const;

/** Training Studio's program cards (Figma 1244:3428): each of the trainee's programs; one is open. */
export function ProgramCards({ cards, view = "grid" }: { cards: ProgramCard[]; view?: "grid" | "list" }) {
  const list = view === "list";
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <ul className={cn(list ? "flex flex-col gap-2" : "grid gap-4 sm:grid-cols-2 xl:grid-cols-3", pending && "opacity-70")} aria-label="Your programs">
      {cards.map((c) => (
        <li key={c.enrolmentId}>
          <button
            type="button"
            aria-current={c.active ? "true" : undefined}
            disabled={pending}
            onClick={() =>
              c.active
                ? undefined
                : start(async () => {
                    await switchProgram(c.enrolmentId);
                    router.push("/learn/studio");
                    router.refresh();
                  })
            }
            className={cn(
              "flex h-full w-full rounded-2xl border bg-surface text-left transition-colors",
              list ? "flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:gap-6" : "flex-col gap-4 p-4",
              c.active ? "border-brand-500 bg-brand-50/60" : "border-subtle hover:border-brand-300",
            )}
          >
            <span className={cn("flex items-start gap-3", list && "min-w-0 sm:flex-1 sm:items-center")}>
              <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-surface text-brand-600 ring-1 ring-subtle">
                <BookOpen className="size-[18px]" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-title-sm font-bold text-primary">{c.name}</span>
                <span className="mt-0.5 block truncate text-caption text-tertiary">{c.sub}</span>
              </span>
              <Badge tone={TONE[c.status]}>{c.status}</Badge>
            </span>
            <span className={cn("flex items-center gap-3", list && "sm:w-64 sm:shrink-0")}>
              <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-mutedbg" aria-hidden>
                <span className="block h-full rounded-full bg-brand-600" style={{ width: `${c.percent}%` }} />
              </span>
              <span className="w-10 text-right text-caption font-medium text-secondary">{c.percent}%</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
