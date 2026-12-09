import { cn } from "@/lib/cn";

/** A radio option drawn as a card: title, optional note and badge. */
export function RadioCard({ name, checked, onChange, title, body, badge, disabled, className }: { name: string; checked: boolean; onChange: () => void; title: string; body?: string; badge?: string; disabled?: boolean; className?: string }) {
  return (
    <label className={cn("flex items-start gap-3 rounded-lg border px-4 py-3", disabled ? "cursor-not-allowed border-input opacity-60" : "cursor-pointer", !disabled && (checked ? "border-brand-500 bg-brand-25" : "border-input hover:bg-inset"), className)}>
      <input type="radio" name={name} checked={checked} onChange={onChange} disabled={disabled} className="mt-0.5 size-4 shrink-0 accent-[var(--brand-600)]" />
      <span className="min-w-0">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-body font-semibold text-primary">
          {title}
          {badge && <span className="rounded-full bg-brand-50 px-2 py-0.5 text-caption font-medium text-brand-700">{badge}</span>}
        </span>
        {body && <span className="mt-0.5 block text-caption text-tertiary">{body}</span>}
      </span>
    </label>
  );
}
