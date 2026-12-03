"use client";

import Link from "next/link";
import { cn } from "@/lib/cn";

/** Underline tabs with counts (Handoff §4.1). Link-based so filters persist in the URL. */
export function Tabs({ items, active, label }: { items: { key: string; label: string; count?: number; href: string }[]; active: string; label: string }) {
  return (
    <nav aria-label={label} className="flex gap-5 border-b border-divider">
      {items.map((t) => {
        const on = t.key === active;
        return (
          <Link
            key={t.key}
            href={t.href}
            aria-current={on ? "page" : undefined}
            className={cn("-mb-px border-b-2 pb-2.5 text-body font-semibold", on ? "border-brand-600 text-brand-600" : "border-transparent text-tertiary hover:text-strong")}
          >
            {t.label}
            {t.count != null && ` (${t.count})`}
          </Link>
        );
      })}
    </nav>
  );
}

export function Segmented<T extends string>({ options, value, onChange, label }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-md bg-mutedbg p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn("rounded-[6px] px-3 py-1.5 text-body font-semibold", value === o.value ? "bg-white text-primary shadow-sm" : "text-tertiary hover:text-strong")}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
