"use client";

import { AlertTriangle, HelpCircle } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Button } from "./button";

type Ask = {
  title: string;
  message?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  /** "danger" for deleting or throwing work away */
  tone?: "danger" | "default";
};
type Pending = Ask & { resolve: (ok: boolean) => void };

const ConfirmContext = createContext<(a: Ask) => Promise<boolean>>(async () => false);

/** `const confirm = useConfirm(); if (!(await confirm({ title: "Delete it?" }))) return;` */
export const useConfirm = () => useContext(ConfirmContext);

/**
 * The app's own yes/no dialog, centred like every other modal, in place of the browser's
 * `window.confirm` box (which browsers draw at the top of the page in their own style).
 */
export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [ask, setAsk] = useState<Pending | null>(null);
  const confirm = useCallback((a: Ask) => new Promise<boolean>((resolve) => setAsk({ ...a, resolve })), []);
  const close = (ok: boolean) => {
    ask?.resolve(ok);
    setAsk(null);
  };
  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {ask && <Dialog ask={ask} onClose={close} />}
    </ConfirmContext.Provider>
  );
}

function Dialog({ ask, onClose }: { ask: Ask; onClose: (ok: boolean) => void }) {
  const panel = useRef<HTMLDivElement>(null);
  const danger = ask.tone === "danger";
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    panel.current?.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    // capture on window so an open Modal underneath doesn't also react to Esc or Tab
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        e.preventDefault();
        onClose(false);
      }
      if (e.key === "Tab") {
        e.stopPropagation();
        const f = panel.current?.querySelectorAll<HTMLElement>("button");
        if (!f?.length) return;
        const first = f[0]!, last = f[f.length - 1]!;
        if (e.shiftKey && document.activeElement === first) (e.preventDefault(), last.focus());
        else if (!e.shiftKey && document.activeElement === last) (e.preventDefault(), first.focus());
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      before?.focus?.();
    };
  }, [onClose]);

  const Icon = danger ? AlertTriangle : HelpCircle;
  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 sm:p-6">
      <div className="absolute inset-0 bg-[var(--scrim)] animate-[rise_150ms_ease-out]" onClick={() => onClose(false)} aria-hidden />
      <div
        ref={panel}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        aria-describedby={ask.message ? "confirm-message" : undefined}
        className="relative w-full max-w-[440px] rounded-xl bg-surface p-6 shadow-modal animate-rise"
      >
        <span className={danger ? "inline-flex size-10 items-center justify-center rounded-lg bg-[#fef3f2] text-error" : "inline-flex size-10 items-center justify-center rounded-lg bg-brand-50 text-brand-600"}>
          <Icon className="size-5" aria-hidden />
        </span>
        <h2 id="confirm-title" className="mt-4 text-title-sm font-bold text-primary">
          {ask.title}
        </h2>
        {ask.message && (
          <p id="confirm-message" className="mt-1.5 text-body text-tertiary">
            {ask.message}
          </p>
        )}
        <div className="mt-6 grid grid-cols-2 gap-3">
          <Button variant="secondary" onClick={() => onClose(false)} data-autofocus={danger || undefined}>
            {ask.cancelLabel ?? "Cancel"}
          </Button>
          <Button variant={danger ? "destructive" : "primary"} onClick={() => onClose(true)} data-autofocus={!danger || undefined}>
            {ask.confirmLabel ?? "OK"}
          </Button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
