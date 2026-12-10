"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { NMark, Star } from "@/components/brand";
import { cn } from "@/lib/cn";
import { useShell } from "./shell-context";
import type { NavGroup } from "./nav";
import { iconFor } from "./icons";

export type SerializableNav = { label?: string; items: { label: string; href: string; icon: string; badge?: number; tourId?: string; exact?: boolean; also?: string[] }[] }[];

export function Sidebar({ groups, roleLabel }: { groups: SerializableNav; roleLabel: string }) {
  const { collapsed, drawerOpen, closeDrawer } = useShell();
  const pathname = usePathname();

  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && closeDrawer();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [drawerOpen, closeDrawer]);

  const rail = collapsed; // ≥1280 user-collapsed; 1024–1279 forced via CSS below
  return (
    <>
      {drawerOpen && <div className="fixed inset-0 z-30 bg-[var(--scrim)] lg:hidden" onClick={closeDrawer} aria-hidden />}
      <aside
        aria-label="Main"
        className={cn(
          "group/side fixed bottom-0 top-[67px] z-40 flex flex-col overflow-hidden border-r border-subtle bg-brand-25 px-3 pb-5 pt-5 transition-[width,transform] duration-200",
          "max-lg:w-[240px] max-lg:shadow-lg",
          drawerOpen ? "max-lg:translate-x-0" : "max-lg:-translate-x-full",
          "lg:sticky lg:top-[67px] lg:h-[calc(100dvh-67px)] lg:translate-x-0",
          rail ? "lg:w-[72px]" : "lg:w-[72px] xl:w-[240px]",
        )}
        data-rail={rail ? "true" : undefined}
      >
        <nav className="flex flex-1 flex-col gap-1 overflow-y-auto">
          {groups.map((g, gi) => (
            <div key={gi} className="flex flex-col gap-1">
              {g.label && (
                <p className={cn("px-3 pb-1 pt-4 text-micro font-medium text-label", rail ? "lg:hidden" : "lg:hidden xl:block")}>{g.label}</p>
              )}
              {g.label && <span className={cn("mx-3 my-2 h-px bg-divider", rail ? "hidden lg:block" : "hidden lg:block xl:hidden")} aria-hidden />}
              {g.items.map((item) => {
                const Icon = iconFor(item.icon);
                const active = item.exact ? pathname === item.href : [item.href, ...(item.also ?? [])].some((h) => pathname === h || pathname.startsWith(h + "/"));
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    data-tour={item.tourId}
                    aria-current={active ? "page" : undefined}
                    title={item.label}
                    className={cn(
                      "flex h-[37px] items-center gap-2.5 rounded-md px-3 text-body",
                      active ? "bg-brand-50 font-semibold text-brand-600" : "font-medium text-strong hover:bg-mutedbg",
                    )}
                  >
                    <Icon className="size-[18px] shrink-0" weight={active ? "fill" : "regular"} aria-hidden />
                    <span className={cn("flex-1 truncate", rail ? "lg:sr-only" : "lg:sr-only xl:not-sr-only")}>{item.label}</span>
                    {item.badge ? (
                      <span className={cn("rounded-full bg-brand-600 px-1.5 text-micro font-semibold text-white", rail ? "lg:hidden" : "lg:hidden xl:inline")}>{item.badge}</span>
                    ) : null}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>
        <Star size={26} className="bottom-24 left-36" opacity={0.18} />
        <Star size={12} className="bottom-20 left-44" opacity={0.18} />
        <div className={cn("mt-4 flex h-14 items-center gap-2.5 rounded-lg bg-brand-50 px-2.5", rail && "lg:justify-center lg:bg-transparent lg:px-0")}>
          <NMark />
          <div className={cn("min-w-0", rail ? "lg:hidden" : "lg:hidden xl:block")}>
            <p className="text-body font-semibold text-primary">Novatr Learn</p>
            <p className="text-caption font-medium text-brand-600">{roleLabel} space</p>
          </div>
        </div>
      </aside>
    </>
  );
}

export type { NavGroup };
