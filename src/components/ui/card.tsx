import Link from "next/link";
import { AlertCircle, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Sketch } from "@/components/sketch/sketch";
import { cn } from "@/lib/cn";
import type { Pose } from "@/lib/sketch";

export function Card({
  title,
  action,
  children,
  className,
  tone = "default",
  padding = 24,
  as: Tag = "section",
  titleId,
  tour,
}: {
  title?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  tone?: "default" | "dark";
  padding?: 0 | 20 | 24;
  as?: "section" | "div" | "article";
  titleId?: string;
  /** anchor for a quick-tour coach mark */
  tour?: string;
}) {
  return (
    <Tag
      data-tour={tour}
      aria-labelledby={title && titleId ? titleId : undefined}
      className={cn(
        "rounded-xl",
        tone === "dark" ? "bg-brand-950 text-white" : "border border-subtle bg-surface",
        { 0: "", 20: "p-5", 24: "p-6" }[padding],
        className,
      )}
    >
      {(title || action) && (
        <header className="mb-5 flex items-center justify-between gap-3">
          {title && (
            <h2 id={titleId} className="flex items-center gap-2.5 text-title-md font-semibold text-primary">
              <span className="h-4 w-[3px] rounded-full bg-brand-600" aria-hidden />
              {title}
            </h2>
          )}
          {action}
        </header>
      )}
      {children}
    </Tag>
  );
}

export function CardLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="text-body font-semibold text-brand-600 hover:underline">
      {children}
    </Link>
  );
}

export function StatCard({ label, value, sub, href, icon: Icon }: { label: string; value: ReactNode; sub?: ReactNode; href?: string; icon?: LucideIcon }) {
  const body = (
    <>
      <div className="flex items-center justify-between text-body font-medium text-secondary">
        {label}
        {Icon && <Icon className="size-4 text-tertiary" aria-hidden />}
      </div>
      <div className="mt-2 text-display font-bold text-primary">{value}</div>
      {sub && <div className="mt-1 text-caption font-medium text-tertiary">{sub}</div>}
    </>
  );
  const cls = "block rounded-xl border border-subtle bg-surface p-5";
  return href ? (
    <Link href={href} className={cn(cls, "hover:border-divider hover:shadow-sm")}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

export function EmptyState({ icon: Icon, sketch, title, body, action, className }: { icon: LucideIcon; /** Sketch in place of the icon, for "all clear" and "nothing here yet" (never for an error or an empty search) */ sketch?: Pose; title: string; body?: string; action?: ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col items-center justify-center px-6 py-10 text-center", className)}>
      {sketch && (
        <span className="sketch-art mb-4 flex h-[92px] w-[132px] items-end justify-center overflow-hidden rounded-lg bg-brand-50 pt-3" aria-hidden>
          <Sketch pose={sketch} height={sketch === "peek" ? 60 : 78} className="sketch-still" />
        </span>
      )}
      {/* with Sketch, the icon only shows for people who turned Sketch off (globals.css) */}
      <span className={cn("mb-3 inline-flex size-11 items-center justify-center rounded-full bg-brand-50 text-brand-600", sketch && "sketch-alt")}>
        <Icon className="size-5" aria-hidden />
      </span>
      <p className="text-title-sm font-bold text-primary">{title}</p>
      {body && <p className="mt-1 max-w-sm text-body text-tertiary">{body}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorBanner({ message, retry }: { message: string; retry?: ReactNode }) {
  return (
    <div role="alert" className="flex items-center gap-3 rounded-md bg-error-bg px-4 py-3 text-body font-medium text-error">
      <AlertCircle className="size-4 shrink-0" aria-hidden />
      <span className="flex-1">{message}</span>
      {retry}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("skeleton", className)} aria-hidden />;
}

export function PageHeader({
  title,
  subtitle,
  breadcrumb,
  current,
  actions,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  breadcrumb?: { label: string; href: string }[];
  /** The last breadcrumb, for this page. Defaults to the title when it's plain text. */
  current?: string;
  actions?: ReactNode;
}) {
  const here = current ?? (typeof title === "string" ? title : null);
  return (
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0">
        {breadcrumb && (
          <nav aria-label="Breadcrumb" className="mb-2 flex flex-wrap items-center gap-1.5 text-body text-muted">
            {breadcrumb.map((b) => (
              <span key={b.href} className="flex items-center gap-1.5">
                <Link href={b.href} className="hover:text-brand-600 hover:underline">
                  {b.label}
                </Link>
                <span aria-hidden>/</span>
              </span>
            ))}
            {here && (
              <span aria-current="page" className="truncate font-semibold text-primary">
                {here}
              </span>
            )}
          </nav>
        )}
        <h1 className="text-[26px] font-bold leading-[1.2] text-primary">{title}</h1>
        {subtitle && <p className="mt-2 text-body-strong font-normal text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-3">{actions}</div>}
    </div>
  );
}
