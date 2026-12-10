"use client";

import { List, SquaresFour } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { cn } from "@/lib/cn";

export type View = "grid" | "list";

/** Cards / list switch. The choice is kept per page in a cookie, so the server draws the right one. */
export function ViewToggle({ name, view }: { name: string; view: View }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const pick = (v: View) => {
    if (v === view) return;
    document.cookie = `view-${name}=${v}; path=/; max-age=31536000; samesite=lax`;
    start(() => router.refresh());
  };
  return (
    <div role="group" aria-label="Layout" className={cn("inline-flex h-10 shrink-0 items-center gap-0.5 rounded-md border border-input bg-surface p-0.5", pending && "opacity-60")}>
      {(
        [
          ["grid", "Cards", SquaresFour],
          ["list", "List", List],
        ] as const
      ).map(([v, label, Icon]) => (
        <button
          key={v}
          type="button"
          aria-pressed={view === v}
          aria-label={`Show as ${label.toLowerCase()}`}
          title={label}
          onClick={() => pick(v)}
          className={cn("inline-flex size-8 items-center justify-center rounded text-tertiary hover:text-primary", view === v && "bg-brand-50 text-brand-600")}
        >
          <Icon className="size-[18px]" weight={view === v ? "fill" : "regular"} aria-hidden />
        </button>
      ))}
    </div>
  );
}
