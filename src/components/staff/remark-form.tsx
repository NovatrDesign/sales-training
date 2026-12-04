"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/form";
import { addRemark } from "@/server/actions/trainees";

/** "+ Add" link that opens an inline remark box (Figma 1299:6544). */
export function AddRemark({ enrolmentId }: { enrolmentId: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)} className="text-body font-semibold text-brand-600 hover:underline">
        + Add
      </button>
    );
  const save = () =>
    start(async () => {
      const res = await addRemark({ enrolmentId, text });
      if (!res.ok) return setError(res.error ?? "Couldn't save.");
      setText("");
      setOpen(false);
      router.refresh();
    });
  return (
    <div className="absolute inset-x-5 top-14 z-10 flex flex-col gap-2 rounded-lg border border-divider bg-surface p-3 shadow-lg">
      <label htmlFor="remark" className="text-caption font-semibold text-label">
        New remark
      </label>
      <Textarea id="remark" rows={3} value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} autoFocus placeholder="Keep it specific. The trainee sees remarks on their Performance page, and they appear in reports." />
      {error && (
        <p role="alert" className="text-caption font-medium text-error">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button variant="tertiary" size="sm" onClick={() => setOpen(false)} disabled={pending}>
          Cancel
        </Button>
        <Button size="sm" onClick={save} loading={pending} disabled={pending || text.trim().length < 3}>
          Save remark
        </Button>
      </div>
    </div>
  );
}
