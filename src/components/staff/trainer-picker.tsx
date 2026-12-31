"use client";

import { cn } from "@/lib/cn";

export type TrainerOption = { id: string; name: string; email: string };

/** Tick any number of trainers. `lead` marks the first one ticked; `locked` ones stay ticked, with the reason beside them. */
export function TrainerPicker({ options, value, onChange, lead, locked, wide }: { options: TrainerOption[]; value: string[]; onChange: (ids: string[]) => void; lead?: boolean; locked?: { id: string; label: string }; wide?: boolean }) {
  if (!options.length) return <p className="text-body text-tertiary">There are no active trainers yet. Invite one from Users first.</p>;
  return (
    <ul className={cn("grid gap-2", !wide && "sm:grid-cols-2")}>
      {options.map((t) => {
        const fixed = locked?.id === t.id;
        const on = fixed || value.includes(t.id);
        const tag = fixed ? locked!.label : lead && value[0] === t.id ? "Lead" : null;
        return (
          <li key={t.id}>
            <label className={cn("flex items-center gap-3 rounded-md border px-3 py-2.5", fixed ? "cursor-default" : "cursor-pointer", on ? "border-brand-600 bg-brand-50" : "border-subtle hover:bg-inset")}>
              <input
                type="checkbox"
                className="size-4 accent-[var(--color-brand-600)]"
                checked={on}
                disabled={fixed}
                onChange={() => onChange(on ? value.filter((x) => x !== t.id) : [...value, t.id])}
              />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-body font-semibold text-primary">{t.name}</span>
                <span className="block truncate text-caption text-tertiary">{t.email}</span>
              </span>
              {tag && <span className="text-caption font-semibold text-brand-600">{tag}</span>}
            </label>
          </li>
        );
      })}
    </ul>
  );
}
