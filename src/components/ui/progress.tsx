import { cn } from "@/lib/cn";

export function ProgressBar({
  value,
  expected,
  tone = "brand",
  className,
  label,
  height = 6,
}: {
  value: number;
  expected?: number;
  tone?: "brand" | "success" | "warning" | "white";
  className?: string;
  label?: string;
  height?: 6 | 8;
}) {
  const v = Math.max(0, Math.min(100, value));
  const fill = { brand: "bg-brand-600", success: "bg-success-dot", warning: "bg-warning-dot", white: "bg-white" }[tone];
  return (
    <div
      role="progressbar"
      aria-valuenow={Math.round(v)}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label}
      className={cn("relative w-full rounded-[3px]", tone === "white" ? "bg-white/25" : "bg-mutedbg", className)}
      style={{ height }}
    >
      <div className={cn("h-full rounded-[3px] transition-[width]", fill)} style={{ width: `${v}%` }} />
      {expected != null && (
        <span className="absolute -top-1 h-[calc(100%+8px)] w-0.5 rounded bg-primary/60" style={{ left: `${Math.min(100, expected)}%` }} title={`Expected ${Math.round(expected)}%`} />
      )}
    </div>
  );
}

export function ProgressRing({
  value,
  size = 100,
  stroke = 6,
  children,
  label,
  onDark,
}: {
  value: number;
  size?: number;
  stroke?: number;
  children?: React.ReactNode;
  label?: string;
  onDark?: boolean;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(100, value));
  return (
    <div className="relative inline-flex shrink-0 items-center justify-center" style={{ width: size, height: size }} role="img" aria-label={label ?? `${Math.round(v)}%`}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={onDark ? "rgba(255,255,255,.2)" : "var(--brand-50)"} strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={onDark ? "#fff" : "var(--brand-600)"}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - v / 100)}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">{children}</div>
    </div>
  );
}
