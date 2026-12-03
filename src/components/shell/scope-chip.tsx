/** Read-only scope label in the top bar ("Sales · 2 batches", "All departments"). */
export function ScopeChip({ role, label }: { role: string; label: string }) {
  return (
    <div className="flex min-w-0 items-center gap-2 text-body">
      <span className="hidden font-semibold text-muted sm:inline">{role}</span>
      <span className="truncate rounded-full border border-divider bg-surface px-3 py-1.5 font-semibold text-strong">{label}</span>
    </div>
  );
}
