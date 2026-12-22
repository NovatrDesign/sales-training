import { useId } from "react";
import { cn } from "@/lib/cn";

/** 4-point star motif in --brand-500 at 8% opacity; decorative only (Handoff §2.5). */
export function Star({ size, className, opacity = 0.08, color = "var(--brand-500)" }: { size: number; className?: string; opacity?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={cn("pointer-events-none absolute", className)} aria-hidden style={{ opacity }}>
      <path d="M12 0c.6 6.4 5.6 11.4 12 12-6.4.6-11.4 5.6-12 12-.6-6.4-5.6-11.4-12-12C6.4 11.4 11.4 6.4 12 0Z" fill={color} />
    </svg>
  );
}

const N_PATH =
  "M0.832628 15.2725H2.66787C3.12596 15.2725 3.49473 14.9009 3.49473 14.4457V6.78778C3.49473 6.59768 3.64743 6.44498 3.83758 6.44498C3.92977 6.44498 4.0162 6.48238 4.07671 6.54288H4.07959L12.5672 15.0334C12.8899 15.3561 13.4142 15.3561 13.7369 15.0334L15.0363 13.7341C15.359 13.4114 15.359 12.887 15.0363 12.5643L12.3771 9.90508C12.3108 9.84168 12.2705 9.75528 12.2705 9.65728C12.2705 9.47298 12.4174 9.32028 12.6018 9.31448H14.4485C14.9066 9.31448 15.2754 8.94278 15.2754 8.48758V0.829742C15.2754 0.371652 14.9038 0.00288298 14.4485 0.00288298H12.6133C12.1552 0.00288298 11.7864 0.374532 11.7864 0.829742V8.46458C11.7864 8.46458 11.7864 8.47898 11.7864 8.48758C11.7864 8.49628 11.7864 8.50198 11.7864 8.51068C11.7749 8.68928 11.6251 8.83048 11.4436 8.83048C11.3543 8.83048 11.2736 8.79588 11.2131 8.74118L2.71396 0.242003C2.39128 -0.0806675 1.86693 -0.0806675 1.54425 0.242003L0.244888 1.54136C-0.0777914 1.86408 -0.0777914 2.38838 0.244888 2.71108L2.90987 5.37608V5.37898C2.9675 5.43948 3.00495 5.52008 3.00783 5.61228C3.01071 5.80538 2.84361 5.96088 2.65058 5.96088H0.826865C0.368775 5.96088 0 6.33258 0 6.78778V14.4457C0 14.9038 0.371656 15.2725 0.826865 15.2725H0.832628Z";

/** The Novatr "N" (public/brand/n-logo.svg, also the favicon at src/app/icon.svg). */
export function NLogo({ className }: { className?: string }) {
  // its own id each time: with a shared one, every logo loses its colour when the first is hidden
  const gradient = `n-${useId().replace(/[^\w-]/g, "")}`;
  return (
    <svg viewBox="0 0 16 16" fill="none" className={cn("size-4 shrink-0", className)} aria-hidden>
      <path d={N_PATH} fill={`url(#${gradient})`} />
      <defs>
        <linearGradient id={gradient} x1="0" y1="8.16668" x2="95.5794" y2="8.16668" gradientUnits="userSpaceOnUse">
          <stop stopColor="#7860FC" />
          <stop offset="0.5" stopColor="#21B7DE" />
          <stop offset="1" stopColor="#7FEB8C" />
        </linearGradient>
      </defs>
    </svg>
  );
}

/** "N Training" wordmark: the Novatr N, then "Training" in Figtree. */
export function Logo({ className, onDark }: { className?: string; onDark?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2 text-[22px] font-bold tracking-[-0.01em]", onDark ? "text-white" : "text-primary", className)} role="img" aria-label="Novatr Training">
      <NLogo className="size-[22px]" />
      <span aria-hidden>Training</span>
    </span>
  );
}

/** The N on a tile, for the sidebar's "Novatr Learn" badge. */
export function NMark({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex size-9 shrink-0 items-center justify-center rounded-md border border-subtle bg-surface", className)} aria-hidden>
      <NLogo className="size-[18px]" />
    </span>
  );
}

/** Google "G" mark, as in Google's "Sign in with Google" button assets. */
export function GoogleG({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={cn("size-[18px]", className)} aria-hidden>
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}
