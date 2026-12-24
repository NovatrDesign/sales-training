"use client";

import Link from "next/link";
import { useState } from "react";
import { X } from "lucide-react";
import { buttonClass } from "@/components/ui/button";
import { hiddenCookie } from "@/lib/sketch-prefs";
import type { Brief } from "@/lib/staff-brief";
import { Sketch } from "./sketch";

/** The one thing to do first, at the top of the trainer and admin dashboards. */
export function StaffBrief({ brief, userId, today }: { brief: Brief; userId: string; /** YYYY-MM-DD in India */ today: string }) {
  const [hidden, setHidden] = useState(false);
  if (hidden) return null;
  const hide = () => {
    document.cookie = `${hiddenCookie(userId)}=${today}; path=/; max-age=172800; samesite=lax`;
    setHidden(true);
  };
  return (
    <section aria-label="What to do first" className="relative flex items-stretch overflow-hidden rounded-xl border border-subtle bg-surface" data-print-hide>
      <div className="flex w-[84px] shrink-0 items-end justify-center overflow-hidden bg-brand-50 pt-3 sm:w-[104px]" aria-hidden>
        <Sketch pose={brief.pose} height={brief.pose === "peek" ? 52 : 74} className="sketch-still" />
      </div>
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-6 gap-y-3 py-4 pl-5 pr-12">
        <div className="min-w-0 flex-1 basis-[200px]">
          <p className="text-title-sm font-bold text-primary">{brief.title}</p>
          <p className="mt-0.5 text-body text-secondary">{brief.body}</p>
        </div>
        {brief.action && (
          <Link href={brief.action.href} className={buttonClass("primary", "sm")}>
            {brief.action.label}
          </Link>
        )}
      </div>
      <button type="button" onClick={hide} aria-label="Hide for today" title="Hide for today" className="absolute right-2 top-2 rounded-md p-1.5 text-tertiary hover:bg-inset hover:text-primary">
        <X className="size-4" aria-hidden />
      </button>
    </section>
  );
}
