"use client";

import { useEffect, useState, useTransition } from "react";
import { resendPasswordReset } from "@/server/actions/auth";
import { formatClock } from "@/lib/time";

/** 45 s resend countdown (Handoff §5.1). */
export function ResendLink({ email }: { email: string }) {
  const [left, setLeft] = useState(45);
  const [pending, start] = useTransition();
  useEffect(() => {
    if (left <= 0) return;
    const t = setTimeout(() => setLeft((l) => l - 1), 1000);
    return () => clearTimeout(t);
  }, [left]);
  return (
    <p className="mt-5 text-body text-secondary" aria-live="polite">
      Didn&apos;t get it?{" "}
      {left > 0 ? (
        <span className="text-tertiary">Resend in {formatClock(left)}</span>
      ) : (
        <button
          type="button"
          disabled={pending}
          className="font-semibold text-brand-600 hover:underline disabled:opacity-50"
          onClick={() => start(async () => { await resendPasswordReset(email); setLeft(45); })}
        >
          Resend link
        </button>
      )}
    </p>
  );
}
