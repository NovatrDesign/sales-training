import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/** One line of a settings card: what it is on the left, its control or value on the right. */
export function SettingRow({ title, body, children, id, className }: { title: ReactNode; body?: ReactNode; children?: ReactNode; id?: string; className?: string }) {
  return (
    <li id={id} className={cn("flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-4 first:pt-0 last:pb-0", className)}>
      <span className="min-w-0 flex-1 basis-56">
        <span className="block text-body font-semibold text-primary">{title}</span>
        {body && <span className="mt-0.5 block text-caption text-tertiary">{body}</span>}
      </span>
      {children && <span className="flex shrink-0 items-center gap-3">{children}</span>}
    </li>
  );
}

export function SettingList({ children }: { children: ReactNode }) {
  return <ul className="divide-y divide-subtle">{children}</ul>;
}
