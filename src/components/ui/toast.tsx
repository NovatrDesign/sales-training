"use client";

import { CheckCircle2, AlertCircle, Info, WifiOff, X } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";

type ToastTone = "success" | "error" | "info" | "offline";
type ToastItem = { id: number; tone: ToastTone; message: string; action?: { label: string; onClick: () => void }; duration?: number };
type Ctx = { toast: (t: Omit<ToastItem, "id">) => void };

const ToastContext = createContext<Ctx>({ toast: () => {} });
export const useToast = () => useContext(ToastContext);

const icons = { success: CheckCircle2, error: AlertCircle, info: Info, offline: WifiOff };

/**
 * Toasts (Handoff §4.1, §8): bottom right, auto-hide after 5 s (or `duration`), optional Undo action.
 * `notice` sits under them in the same stack. The stack's height is kept in `--corner-stack`, so cards
 * pinned to the same corner can use the `above-toasts` class and are never covered.
 */
export function ToastProvider({ children, notice }: { children: ReactNode; notice?: ReactNode }) {
  const stack = useRef<HTMLDivElement>(null);
  const [items, setItems] = useState<ToastItem[]>([]);
  const dismiss = useCallback((id: number) => setItems((xs) => xs.filter((x) => x.id !== id)), []);
  const toast = useCallback(
    (t: Omit<ToastItem, "id">) => {
      const id = Date.now() + Math.random();
      setItems((xs) => [...xs.slice(-2), { ...t, id }]);
      if (t.tone !== "offline") setTimeout(() => dismiss(id), t.duration ?? 5000);
    },
    [dismiss],
  );

  // Offline state (Handoff §7.1)
  useEffect(() => {
    const off = () => toast({ tone: "offline", message: "You're offline. Progress will sync when you reconnect." });
    const on = () => setItems((xs) => xs.filter((x) => x.tone !== "offline"));
    window.addEventListener("offline", off);
    window.addEventListener("online", on);
    return () => {
      window.removeEventListener("offline", off);
      window.removeEventListener("online", on);
    };
  }, [toast]);

  useEffect(() => {
    const el = stack.current;
    if (!el) return;
    const root = document.documentElement;
    const ro = new ResizeObserver(() => root.style.setProperty("--corner-stack", el.offsetHeight ? `${el.offsetHeight + 12}px` : "0px"));
    ro.observe(el);
    return () => {
      ro.disconnect();
      root.style.removeProperty("--corner-stack");
    };
  }, []);

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <div ref={stack} className="pointer-events-none fixed bottom-6 right-6 z-[60] w-[min(380px,calc(100vw-48px))]" data-print-hide>
        <div className="flex flex-col gap-2" aria-live="polite" role="status">
          {items.map((t) => {
            const Icon = icons[t.tone];
            return (
              <div key={t.id} className="pointer-events-auto flex items-center gap-3 rounded-lg bg-[#101828] px-4 py-3 text-body font-medium text-white shadow-lg animate-rise">
                <Icon className={cn("size-4 shrink-0", { success: "text-[#47cd89]", error: "text-[#f97066]", info: "text-[#84adff]", offline: "text-[#fdb022]" }[t.tone])} aria-hidden />
                <span className="flex-1">{t.message}</span>
                {t.action && (
                  <button type="button" className="font-semibold text-[#bdb4fe] hover:underline" onClick={() => { t.action!.onClick(); dismiss(t.id); }}>
                    {t.action.label}
                  </button>
                )}
                <button type="button" aria-label="Dismiss" onClick={() => dismiss(t.id)} className="text-white/60 hover:text-white">
                  <X className="size-4" />
                </button>
              </div>
            );
          })}
        </div>
        {notice}
      </div>
    </ToastContext.Provider>
  );
}
