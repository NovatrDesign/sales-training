import { cn } from "@/lib/cn";

/** 4-point star motif in --brand-500 at 8% opacity; decorative only (Handoff §2.5). */
export function Star({ size, className, opacity = 0.08, color = "var(--brand-500)" }: { size: number; className?: string; opacity?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={cn("pointer-events-none absolute", className)} aria-hidden style={{ opacity }}>
      <path d="M12 0c.6 6.4 5.6 11.4 12 12-6.4.6-11.4 5.6-12 12-.6-6.4-5.6-11.4-12-12C6.4 11.4 11.4 6.4 12 0Z" fill={color} />
    </svg>
  );
}

/** "N. Training" wordmark. Rendered as text in Figtree, as in the Novatr Figma file. */
export function Logo({ className, onDark }: { className?: string; onDark?: boolean }) {
  return (
    <span className={cn("inline-flex items-baseline text-[22px] font-bold tracking-[-0.01em]", onDark ? "text-white" : "text-primary", className)} aria-label="N. Training">
      <span className={onDark ? "text-[#bdb4fe]" : "text-brand-600"} aria-hidden>
        N.
      </span>
      <span aria-hidden>Training</span>
    </span>
  );
}

export function NMark({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex size-9 items-center justify-center rounded-md bg-brand-600 text-[15px] font-bold text-white", className)} aria-hidden>
      N.
    </span>
  );
}

/** Placeholder Google "G" (Handoff §1: final asset pending). */
export function GoogleG({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={cn("size-[18px]", className)} aria-hidden>
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1Z" />
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23Z" />
      <path fill="#FBBC05" d="M5.84 14.1A6.6 6.6 0 0 1 5.5 12c0-.73.13-1.44.34-2.1V7.06H2.18A11 11 0 0 0 1 12c0 1.78.43 3.45 1.18 4.94l3.66-2.84Z" />
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15A10.6 10.6 0 0 0 12 1 11 11 0 0 0 2.18 7.06l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38Z" />
    </svg>
  );
}
