"use client";

import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { isStalePageError, STALE_PAGE_EVENT } from "@/lib/stale-page";

/** Stays on screen once a page turns out to be older than the live version. Never refreshes by itself, so typed text can be copied first. */
export function UpdateNotice() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const on = () => setShow(true);
    const rejected = (e: PromiseRejectionEvent) => {
      if (isStalePageError(e.reason)) on();
    };
    window.addEventListener(STALE_PAGE_EVENT, on);
    window.addEventListener("unhandledrejection", rejected);
    return () => {
      window.removeEventListener(STALE_PAGE_EVENT, on);
      window.removeEventListener("unhandledrejection", rejected);
    };
  }, []);
  if (!show) return null;
  return (
    <div role="alert" className="fixed inset-x-4 bottom-6 z-[70] mx-auto flex max-w-[520px] flex-wrap items-center gap-3 rounded-lg border border-divider bg-surface px-4 py-3 text-body text-primary shadow-lg">
      <RefreshCw className="size-4 shrink-0 text-brand-600" aria-hidden />
      <span className="min-w-[180px] flex-1 font-medium">The portal was just updated. Refresh the page to carry on.</span>
      <Button size="sm" onClick={() => window.location.reload()}>
        Refresh
      </Button>
    </div>
  );
}
