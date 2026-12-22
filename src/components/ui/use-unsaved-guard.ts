"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useConfirm } from "./confirm";

/**
 * While `dirty`, asks before a link inside the app throws away what's been typed (sidebar,
 * breadcrumb, notifications), and uses the browser's own warning for closing or reloading the tab.
 * The browser's Back button isn't covered: Next.js gives no way to stop it.
 */
export function useUnsavedGuard(dirty: boolean) {
  const ask = useConfirm();
  const router = useRouter();
  useEffect(() => {
    if (!dirty) return;
    const onUnload = (e: BeforeUnloadEvent) => e.preventDefault();
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.<HTMLAnchorElement>("a[href]");
      if (!a || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin || (url.pathname === location.pathname && url.search === location.search)) return;
      // before React and next/link see it (window, capture phase)
      e.preventDefault();
      e.stopPropagation();
      void ask({ title: "Discard your changes?", message: "What you've filled in so far is lost.", confirmLabel: "Discard", tone: "danger" }).then((ok) => {
        if (ok) router.push(url.pathname + url.search + url.hash);
      });
    };
    window.addEventListener("beforeunload", onUnload);
    window.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", onUnload);
      window.removeEventListener("click", onClick, true);
    };
  }, [dirty, ask, router]);
}
