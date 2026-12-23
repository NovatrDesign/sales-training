"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { addFollowUp, resolveQuery } from "@/server/actions/queries";

/** After an answer: "Ask a follow-up" or "Yes, mark resolved" (PRD 5.6). */
export function ThreadActions({ queryId, status, answered }: { queryId: string; status: "open" | "answered" | "resolved" | "reassigned"; answered: boolean }) {
  const [text, setText] = useState("");
  const [sent, setSent] = useState(false);
  const [composing, setComposing] = useState(status === "open" && !answered);
  const [pending, start] = useTransition();
  const router = useRouter();
  const { toast } = useToast();

  if (status === "resolved") {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-divider bg-inset px-6 py-4 text-body text-secondary">
        <span className="inline-flex items-center gap-2">
          <CheckCircle2 className="size-4 text-success" aria-hidden /> You marked this resolved.
        </span>
        <Button
          size="sm"
          variant="tertiary"
          onClick={() => start(async () => { await resolveQuery(queryId, false); router.refresh(); })}
          disabled={pending}
        >
          Reopen
        </Button>
      </div>
    );
  }

  return (
    <div className="border-t border-divider px-6 py-4">
      {status === "answered" && !composing && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-body font-medium text-strong">Did this answer your question?</p>
          <div className="flex gap-3">
            <Button variant="secondary" onClick={() => setComposing(true)}>
              Ask a follow-up
            </Button>
            <Button
              loading={pending}
              icon={<CheckCircle2 className="size-4" aria-hidden />}
              onClick={() =>
                start(async () => {
                  const r = await resolveQuery(queryId, true);
                  if (!r.ok) return toast({ tone: "error", message: r.error! });
                  toast({ tone: "success", message: "Marked resolved.", action: { label: "Undo", onClick: () => void resolveQuery(queryId, false).then(() => router.refresh()) } });
                  router.refresh();
                })
              }
            >
              Yes, mark resolved
            </Button>
          </div>
        </div>
      )}
      {(composing || status === "open" || status === "reassigned") && (
        <form
          className="flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            start(async () => {
              const r = await addFollowUp(queryId, text);
              if (!r.ok) return toast({ tone: "error", message: r.error! });
              setText("");
              setComposing(false);
              setSent(true); // shown under the box: a toast would sit on top of the Send button
              router.refresh();
            });
          }}
        >
          <label htmlFor="followup" className="sr-only">
            Add a message
          </label>
          <Textarea id="followup" rows={3} value={text} onChange={(e) => (setText(e.target.value), setSent(false))} placeholder={status === "answered" ? "What's still unclear?" : "Add more detail while you wait"} maxLength={4000} />
          <div className="flex items-center justify-end gap-2">
            <span role="status" className="mr-auto text-body font-medium text-success">
              {sent && "Message sent."}
            </span>
            {status === "answered" && (
              <Button variant="secondary" size="sm" onClick={() => setComposing(false)}>
                Cancel
              </Button>
            )}
            <Button type="submit" size="sm" loading={pending} disabled={!text.trim()} icon={<Send className="size-3.5" aria-hidden />}>
              Send
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
