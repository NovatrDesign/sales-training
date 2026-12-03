import Link from "next/link";
import { ArrowLeft, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export function AuthCard({ icon: Icon, title, intro, children }: { icon?: LucideIcon; title: string; intro?: ReactNode; children: ReactNode }) {
  return (
    <div className="rounded-2xl border border-subtle bg-surface p-6 shadow-sm sm:p-10">
      {Icon && (
        <span className="mb-5 inline-flex size-12 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
          <Icon className="size-5" aria-hidden />
        </span>
      )}
      <h1 className="text-[26px] font-bold leading-[1.2] text-primary">{title}</h1>
      {intro && <p className="mt-3 text-body-strong font-normal text-secondary">{intro}</p>}
      <div className="mt-6">{children}</div>
    </div>
  );
}

export function BackToSignIn() {
  return (
    <Link href="/login" className="mt-6 inline-flex items-center gap-1.5 text-body font-semibold text-brand-600 hover:underline">
      <ArrowLeft className="size-3.5" aria-hidden /> Back to sign in
    </Link>
  );
}
