import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";
import { CATEGORY, type Category } from "@/lib/categories";

export type Tone = "success" | "warning" | "error" | "critical" | "info" | "neutral" | "brand" | "brand-solid";

const tones: Record<Tone, string> = {
  success: "bg-success-bg text-success",
  warning: "bg-warning-bg text-warning",
  error: "bg-error-bg text-error",
  critical: "bg-critical-bg text-critical",
  info: "bg-info-bg text-info",
  neutral: "bg-mutedbg text-[#475467]",
  brand: "bg-brand-50 text-brand-600",
  "brand-solid": "bg-brand-600 text-white",
};
const dots: Partial<Record<Tone, string>> = {
  success: "bg-success-dot",
  warning: "bg-warning-dot",
  error: "bg-error",
  critical: "bg-critical",
  info: "bg-info",
  neutral: "bg-[#667085]",
  brand: "bg-brand-600",
};

export function Badge({ tone = "neutral", dot, children, className }: { tone?: Tone; dot?: boolean; children: ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-[3px] text-caption font-semibold", tones[tone], className)}>
      {dot && <span className={cn("size-1.5 rounded-full", dots[tone])} aria-hidden />}
      {children}
    </span>
  );
}

export function CategoryTag({ category, children, className, icon }: { category: Category; children?: ReactNode; className?: string; icon?: LucideIcon }) {
  const c = CATEGORY[category];
  const Icon = icon ?? c.icon;
  return (
    <span
      className={cn("inline-flex items-center gap-1 whitespace-nowrap rounded-sm px-2 py-0.5 text-micro font-semibold", className)}
      style={{ background: `var(--cat-${category}-bg)`, color: `var(--cat-${category}-fg)` }}
    >
      <Icon className="size-3" aria-hidden />
      {children ?? c.label}
    </span>
  );
}

export function Chip({ icon, children, className }: { icon?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full border border-divider bg-surface px-3 py-1.5 text-body font-semibold text-strong", className)}>
      {icon}
      {children}
    </span>
  );
}
