"use client";

import { Link2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";
import { Button, IconButton } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";

/** The entry side panel (Figma 1271:3634). It lives in the URL (?entry=), so it can be linked. */
export function EntryPanel({ closeHref, labelledBy, children }: { closeHref: string; labelledBy: string; children: ReactNode }) {
  const router = useRouter();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && router.push(closeHref, { scroll: false });
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
      prev?.focus?.();
    };
  }, [closeHref, router]);
  return (
    <div className="fixed inset-0 z-50" data-print-hide>
      <button type="button" aria-label="Close" tabIndex={-1} className="absolute inset-0 bg-[#101828]/40" onClick={() => router.push(closeHref, { scroll: false })} />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        tabIndex={-1}
        className="absolute inset-y-0 right-0 flex w-full max-w-[460px] flex-col gap-4 overflow-y-auto bg-surface p-6 shadow-xl outline-none"
      >
        <div className="absolute right-4 top-4">
          <IconButton label="Close" className="text-muted" onClick={() => router.push(closeHref, { scroll: false })}>
            <X className="size-5" aria-hidden />
          </IconButton>
        </div>
        {children}
      </div>
    </div>
  );
}

export function CopyLinkButton() {
  const { toast } = useToast();
  return (
    <Button
      variant="secondary"
      icon={<Link2 className="size-4" aria-hidden />}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(window.location.href);
          toast({ tone: "success", message: "Link copied. Only admins can open it." });
        } catch {
          toast({ tone: "error", message: "Couldn't copy. Copy the address from your browser instead." });
        }
      }}
    >
      Copy link
    </Button>
  );
}

/** Scrolls a row into the middle of the screen once (the audit entry a deleted link led to). */
export function ScrollToRow({ id }: { id: string }) {
  useEffect(() => {
    document.getElementById(id)?.scrollIntoView({ block: "center" });
  }, [id]);
  return null;
}
