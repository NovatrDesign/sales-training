"use client";

import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useToast } from "@/components/ui/toast";
import { commitDelete, type DeleteOp } from "@/server/actions/undoable";

/*
 * Undo for deletes. The thing disappears at once and a toast offers Undo for UNDO_MS. Only when
 * that time is up is the delete sent to the server, so Undo just shows it again. The provider sits
 * in the root layout, so moving to another page doesn't cancel a pending delete; closing the tab
 * sends it with a beacon.
 */

export const UNDO_MS = 8000;

type Pending = { key: string; op: DeleteOp; timer: ReturnType<typeof setTimeout>; after?: () => void };
type Ctx = { hidden: ReadonlySet<string>; remove: (r: { key: string; op: DeleteOp; message: string; after?: () => void }) => void };

const UndoContext = createContext<Ctx>({ hidden: new Set(), remove: () => {} });

export function UndoProvider({ children }: { children: ReactNode }) {
  const { toast } = useToast();
  const router = useRouter();
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  const pending = useRef(new Map<string, Pending>());

  const show = useCallback((key: string) => setHidden((h) => { const n = new Set(h); n.delete(key); return n; }), []);

  const commit = useCallback(
    async (key: string) => {
      const p = pending.current.get(key);
      if (!p) return;
      pending.current.delete(key);
      const r = await commitDelete(p.op).catch(() => ({ ok: false as const, error: "That couldn't be deleted. Check your connection and try again." }));
      if (!r.ok) {
        show(key);
        toast({ tone: "error", message: r.error });
        return;
      }
      p.after?.();
      router.refresh();
      // keep it hidden until the refreshed page no longer has it
      setTimeout(() => show(key), 3000);
    },
    [router, show, toast],
  );

  const remove = useCallback<Ctx["remove"]>(
    ({ key, op, message, after }) => {
      if (pending.current.has(key)) return;
      setHidden((h) => new Set(h).add(key));
      const timer = setTimeout(() => void commit(key), UNDO_MS);
      pending.current.set(key, { key, op, timer, after });
      toast({
        tone: "success",
        message,
        duration: UNDO_MS,
        action: {
          label: "Undo",
          onClick: () => {
            const p = pending.current.get(key);
            if (!p) return;
            clearTimeout(p.timer);
            pending.current.delete(key);
            show(key);
          },
        },
      });
    },
    [commit, show, toast],
  );

  // closing or leaving the site: send what's still waiting
  useEffect(() => {
    const flush = () => {
      const ops = [...pending.current.values()];
      if (!ops.length) return;
      for (const p of ops) clearTimeout(p.timer);
      pending.current.clear();
      navigator.sendBeacon("/api/undo-commit", JSON.stringify(ops.map((p) => p.op)));
    };
    window.addEventListener("pagehide", flush);
    return () => window.removeEventListener("pagehide", flush);
  }, []);

  return <UndoContext.Provider value={{ hidden, remove }}>{children}</UndoContext.Provider>;
}

/** `remove({ key, op, message })` hides `key`, shows "message · Undo", and deletes when the time is up. */
export const useUndoDelete = () => useContext(UndoContext).remove;

/** Every key waiting to be deleted, for lists that hide several rows. */
export const useUndoHiddenSet = () => useContext(UndoContext).hidden;

/** True while `key` is waiting to be deleted. */
export const useUndoHidden = (key: string) => useContext(UndoContext).hidden.has(key);

/** Renders nothing while `k` is waiting to be deleted. Adds no element, so it works around table rows. */
export function UndoHide({ k, children }: { k: string; children: ReactNode }) {
  return useUndoHidden(k) ? null : <>{children}</>;
}
