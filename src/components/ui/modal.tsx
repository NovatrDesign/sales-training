"use client";

import { X } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/cn";
import { useMounted } from "./use-mounted";
import { useConfirm } from "./confirm";

/**
 * Modal (Handoff §4.1, §8): 150 ms fade and 8 px rise; scrim click and Esc close unless the
 * form is dirty (then confirm). Focus moves to the first field and returns to the trigger on close.
 */
export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = "sm",
  dirty,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  size?: "sm" | "md" | "lg";
  dirty?: boolean;
}) {
  const mounted = useMounted();
  const panel = useRef<HTMLDivElement>(null);
  const trigger = useRef<Element | null>(null);

  const ask = useConfirm();
  const requestClose = async () => {
    if (dirty && !(await ask({ title: "Discard your changes?", confirmLabel: "Discard", tone: "danger" }))) return;
    onClose();
  };
  // the key handler below is set up once per opening, so it reads the latest `dirty` through this
  const latestClose = useRef(requestClose);
  useEffect(() => {
    latestClose.current = requestClose;
  });

  useEffect(() => {
    if (!open) return;
    trigger.current = document.activeElement;
    const el = panel.current;
    const first = el?.querySelector<HTMLElement>("input:not([type=hidden]), textarea, select, button[data-autofocus]") ?? el;
    first?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        void latestClose.current();
      }
      if (e.key === "Tab" && el) {
        const f = el.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input:not([disabled]):not([type=hidden]), select, textarea, [tabindex]:not([tabindex="-1"])');
        if (!f.length) return;
        const firstEl = f[0]!, lastEl = f[f.length - 1]!;
        if (e.shiftKey && document.activeElement === firstEl) { e.preventDefault(); lastEl.focus(); }
        else if (!e.shiftKey && document.activeElement === lastEl) { e.preventDefault(); firstEl.focus(); }
      }
    };
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      (trigger.current as HTMLElement | null)?.focus?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, mounted]);

  if (!open || !mounted) return null;
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6">
      <div className="absolute inset-0 bg-[var(--scrim)] animate-[rise_150ms_ease-out]" onClick={requestClose} aria-hidden />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
        tabIndex={-1}
        className={cn(
          "relative flex max-h-[100dvh] w-full flex-col bg-surface shadow-modal outline-none animate-rise max-sm:h-[100dvh] sm:max-h-[calc(100dvh-48px)] sm:rounded-xl",
          { sm: "sm:max-w-[480px]", md: "sm:max-w-[640px]", lg: "sm:max-w-[800px]" }[size],
        )}
      >
        <div className="flex items-start justify-between gap-4 px-6 pt-6">
          <div>
            <h2 id="modal-title" className="text-title-sm font-bold text-primary">
              {title}
            </h2>
            {description && <p className="mt-1 text-body text-tertiary">{description}</p>}
          </div>
          <button type="button" onClick={requestClose} aria-label="Close" className="-mr-2 -mt-1 flex size-8 items-center justify-center rounded-md text-tertiary hover:bg-mutedbg">
            <X className="size-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>
        {footer && <div className="flex justify-end gap-3 border-t border-divider px-6 py-4">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}
