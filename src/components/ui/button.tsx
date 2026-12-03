import Link from "next/link";
import { Loader2 } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/cn";

type Variant = "primary" | "secondary" | "tertiary" | "destructive" | "inverse";
type Size = "sm" | "md" | "lg";

const base =
  "inline-flex items-center justify-center gap-2 rounded-md font-semibold text-body-strong whitespace-nowrap transition-[background,filter,opacity] select-none disabled:opacity-40 disabled:pointer-events-none aria-disabled:opacity-40 aria-disabled:pointer-events-none";
const variants: Record<Variant, string> = {
  primary: "bg-brand-600 text-white hover:brightness-[0.92]",
  secondary: "bg-surface text-strong border border-input hover:bg-inset",
  tertiary: "text-brand-600 hover:bg-brand-50",
  destructive: "bg-[#d92d20] text-white hover:brightness-[0.92]",
  inverse: "bg-white text-primary hover:bg-white/90",
};
const sizes: Record<Size, string> = {
  sm: "h-[33px] px-3 text-body",
  md: "h-10 px-4",
  lg: "h-11 px-5",
};

export function buttonClass(variant: Variant = "primary", size: Size = "md", className?: string) {
  return cn(base, variants[variant], sizes[size], className);
}

type Common = { variant?: Variant; size?: Size; icon?: ReactNode; iconRight?: ReactNode; loading?: boolean };

export function Button({
  variant,
  size,
  icon,
  iconRight,
  loading,
  className,
  children,
  disabled,
  type = "button",
  ...rest
}: Common & ComponentProps<"button">) {
  return (
    <button type={type} className={buttonClass(variant, size, className)} disabled={disabled || loading} aria-busy={loading || undefined} {...rest}>
      {loading ? <Loader2 className="size-4 animate-spin" aria-hidden /> : icon}
      {children}
      {iconRight}
    </button>
  );
}

export function LinkButton({
  variant,
  size,
  icon,
  iconRight,
  className,
  children,
  ...rest
}: Common & ComponentProps<typeof Link>) {
  return (
    <Link className={buttonClass(variant, size, className)} {...rest}>
      {icon}
      {children}
      {iconRight}
    </Link>
  );
}

export function IconButton({
  label,
  badge,
  className,
  children,
  ...rest
}: { label: string; badge?: boolean } & ComponentProps<"button">) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cn("relative inline-flex size-9 items-center justify-center rounded-md text-secondary hover:bg-mutedbg", className)}
      {...rest}
    >
      {children}
      {badge && <span className="absolute right-2 top-2 size-2 rounded-full border-2 border-white bg-[#d92d20]" aria-hidden />}
    </button>
  );
}
