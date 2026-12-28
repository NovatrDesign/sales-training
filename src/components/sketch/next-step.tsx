"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { X } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { buttonClass } from "@/components/ui/button";
import { Sketch } from "./sketch";

export type Step = { title: string; body: string; action?: { label: string; href: string } };

/** What was just finished, and the usual next step. Stays until it's closed or they move on. */
export function NextStepCard({ step, onClose }: { step: Step; onClose?: () => void }) {
  const [closed, setClosed] = useState(false);
  if (closed) return null;
  const close = () => {
    setClosed(true);
    onClose?.();
  };
  return (
    <div role="status" className="above-toasts fixed right-6 z-40 flex w-[380px] max-w-[calc(100vw-48px)] animate-rise items-stretch overflow-hidden rounded-xl border border-divider bg-surface shadow-lg" data-print-hide>
      <div className="sketch-art flex w-[88px] shrink-0 items-end justify-center bg-brand-50 pt-3" aria-hidden>
        <Sketch pose="build" height={72} />
      </div>
      <div className="min-w-0 flex-1 py-4 pl-4 pr-9">
        <p className="text-body-strong font-bold text-primary">{step.title}</p>
        <p className="mt-0.5 text-body text-secondary">{step.body}</p>
        {step.action && (
          <Link href={step.action.href} onClick={close} className={buttonClass("secondary", "sm", "mt-3")}>
            {step.action.label}
          </Link>
        )}
      </div>
      <button type="button" onClick={close} aria-label="Close" className="absolute right-2 top-2 rounded-md p-1.5 text-tertiary hover:bg-inset hover:text-primary">
        <X className="size-4" aria-hidden />
      </button>
    </div>
  );
}

type Shown = { id: number; path: string; step: Step };
const Ctx = createContext<{ show: (path: string, step: Step) => void }>({ show: () => {} });
/** `show(path, step)`: the card appears on that page and goes when they leave it. */
export const useNextStep = () => useContext(Ctx);

export function NextStepProvider({ children }: { children: ReactNode }) {
  const path = usePathname();
  const [shown, setShown] = useState<Shown | null>(null);
  const arrived = useRef(false);
  const show = useCallback((to: string, step: Step) => {
    arrived.current = false;
    setShown({ id: Date.now(), path: to, step });
  }, []);
  useEffect(() => {
    if (!shown) return;
    if (path === shown.path) arrived.current = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the page they were on is gone
    else if (arrived.current) setShown(null);
  }, [path, shown]);
  const value = useMemo(() => ({ show }), [show]);
  return (
    <Ctx.Provider value={value}>
      {children}
      {shown && shown.path === path && <NextStepCard key={shown.id} step={shown.step} onClose={() => setShown(null)} />}
    </Ctx.Provider>
  );
}
