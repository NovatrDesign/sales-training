import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronRight, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";

/** A to-do tile: a count, what it is, one line of detail; the whole tile opens the list. */
export function TodoTile({ href, icon: Icon, count, label, sub }: { href: string; icon: LucideIcon; count: number; label: string; sub: ReactNode }) {
  const busy = count > 0;
  return (
    <Link
      href={href}
      className={cn(
        "group flex flex-col rounded-xl border bg-surface p-5 hover:shadow-sm",
        busy ? "border-brand-500/40" : "border-subtle hover:border-divider",
      )}
    >
      <span className="flex items-center justify-between">
        <span className={cn("inline-flex size-9 items-center justify-center rounded-lg", busy ? "bg-brand-50 text-brand-600" : "bg-inset text-tertiary")}>
          <Icon className="size-[18px]" aria-hidden />
        </span>
        <span className="inline-flex items-center gap-1 text-caption font-semibold text-brand-600 group-hover:underline">
          Open <ChevronRight className="size-3.5" aria-hidden />
        </span>
      </span>
      <span className="mt-3 flex items-baseline gap-2">
        <span className="text-display font-bold text-primary">{count}</span>
        <span className="text-body-strong font-semibold text-secondary">{label}</span>
      </span>
      <span className="mt-1 text-caption font-medium text-tertiary">{sub}</span>
    </Link>
  );
}
