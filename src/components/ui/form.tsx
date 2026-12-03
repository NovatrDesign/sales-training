"use client";

import { Eye, EyeOff, Lock, Check } from "lucide-react";
import { useId, useState, type ComponentProps, type ReactNode } from "react";
import { cn } from "@/lib/cn";

export const inputClass =
  "h-10 w-full rounded-md border border-input bg-surface px-3 text-body-strong font-normal text-body placeholder:text-placeholder outline-none transition-shadow focus:border-brand-500 focus:shadow-[var(--ring-focus)] aria-[invalid=true]:border-[#fda29b] disabled:bg-mutedbg";

export function Field({
  label,
  hint,
  error,
  labelAside,
  children,
  id,
  className,
}: {
  label: string;
  hint?: ReactNode;
  error?: string | null;
  labelAside?: ReactNode;
  children: (props: { id: string; "aria-invalid"?: boolean; "aria-describedby"?: string }) => ReactNode;
  id?: string;
  className?: string;
}) {
  const auto = useId();
  const fid = id ?? auto;
  const descId = error || hint ? `${fid}-desc` : undefined;
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={fid} className="text-body font-medium text-body">
          {label}
        </label>
        {labelAside}
      </div>
      {children({ id: fid, "aria-invalid": error ? true : undefined, "aria-describedby": descId })}
      {error ? (
        <p id={descId} className="text-caption font-medium text-error" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p id={descId} className="text-caption text-tertiary">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function Input({ prefixIcon, className, ...rest }: { prefixIcon?: ReactNode } & ComponentProps<"input">) {
  if (!prefixIcon) return <input className={cn(inputClass, className)} {...rest} />;
  return (
    <div className="relative">
      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-tertiary [&>svg]:size-[18px]">{prefixIcon}</span>
      <input className={cn(inputClass, "pl-10", className)} {...rest} />
    </div>
  );
}

export function PasswordInput({ className, ...rest }: ComponentProps<"input">) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Lock className="pointer-events-none absolute left-3 top-1/2 size-[18px] -translate-y-1/2 text-tertiary" aria-hidden />
      <input type={show ? "text" : "password"} className={cn(inputClass, "pl-10 pr-10", className)} {...rest} />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        className="absolute right-2 top-1/2 flex size-7 -translate-y-1/2 items-center justify-center rounded-md text-tertiary hover:text-body"
        aria-label={show ? "Hide password" : "Show password"}
        aria-pressed={show}
      >
        {show ? <EyeOff className="size-[18px]" /> : <Eye className="size-[18px]" />}
      </button>
    </div>
  );
}

export function Textarea({ className, ...rest }: ComponentProps<"textarea">) {
  return <textarea className={cn(inputClass, "h-auto min-h-24 py-2.5 leading-[1.4]", className)} {...rest} />;
}

export function Select({ className, children, ...rest }: ComponentProps<"select">) {
  return (
    <select className={cn(inputClass, "appearance-none bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2216%22 height=%2216%22 fill=%22none%22 stroke=%22%23667085%22 stroke-width=%222%22><path d=%22m4 6 4 4 4-4%22/></svg>')] bg-[right_12px_center] bg-no-repeat pr-9", className)} {...rest}>
      {children}
    </select>
  );
}

export function Checkbox({ label, className, ...rest }: { label: ReactNode } & Omit<ComponentProps<"input">, "type">) {
  return (
    <label className={cn("inline-flex cursor-pointer items-center gap-2 text-body text-body", className)}>
      <span className="relative inline-flex size-4 shrink-0">
        <input type="checkbox" className="peer size-4 cursor-pointer appearance-none rounded-[4px] border border-input bg-white checked:border-brand-600 checked:bg-brand-600 focus-visible:shadow-[var(--ring-focus)]" {...rest} />
        <Check className="pointer-events-none absolute left-0.5 top-0.5 size-3 text-white opacity-0 peer-checked:opacity-100" strokeWidth={3} aria-hidden />
      </span>
      {label}
    </label>
  );
}

export function Toggle({
  checked,
  onChange,
  disabled,
  locked,
  label,
  name,
}: {
  checked: boolean;
  onChange?: (v: boolean) => void;
  disabled?: boolean;
  locked?: boolean;
  label: string;
  name?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled || locked}
      onClick={() => onChange?.(!checked)}
      className={cn(
        "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors disabled:cursor-not-allowed",
        checked ? "bg-brand-600" : "bg-[#eaecf0]",
        disabled && !locked && "opacity-40",
      )}
    >
      {name && <input type="hidden" name={name} value={checked ? "on" : "off"} />}
      <span className={cn("inline-block size-4 rounded-full bg-white shadow-sm transition-transform", checked ? "translate-x-[18px]" : "translate-x-0.5")} />
      {locked && <Lock className="absolute -right-5 size-3.5 text-tertiary" aria-label="Locked" />}
    </button>
  );
}
