"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { CheckCheck, Link2, Paperclip, Send, Shuffle, X } from "lucide-react";
import type { SubmissionFile } from "@/db/schema";
import { Button } from "@/components/ui/button";
import { Field, Select, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { ACCEPT_ATTR, checkFile } from "@/lib/uploads";
import { uploadFile } from "@/lib/upload-client";
import { markQueryAnswered, reassignQuery, replyToQuery } from "@/server/actions/queries";

type Resource = { id: string; label: string };

/** Reply composer (Figma 1267:3617): text, an optional file, and an optional link to an item in the trainee's program. */
export function QueryComposer({
  queryId,
  traineeFirstName,
  resources,
  blobEnabled,
}: {
  queryId: string;
  traineeFirstName: string;
  resources: Resource[];
  blobEnabled: boolean;
}) {
  const router = useRouter();
  const [body, setBody] = useState("");
  const [sent, setSent] = useState(false);
  const [file, setFile] = useState<SubmissionFile | null>(null);
  const [uploading, setUploading] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [linked, setLinked] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const pick = async (f: File | undefined) => {
    if (!f) return;
    const problem = checkFile(f);
    if (problem) return setError(problem);
    setError(null);
    setUploading(true);
    try {
      setFile(await uploadFile(f, "queries", { blobEnabled }));
    } catch {
      setError("The file didn't upload. Try again.");
    } finally {
      setUploading(false);
    }
  };

  const send = () =>
    start(async () => {
      setError(null);
      const res = await replyToQuery({
        queryId,
        body,
        attachment: file,
        linkedActivityId: linked || null,
      });
      if (!res.ok) return setError(res.error ?? "Couldn't send the reply.");
      setBody("");
      setFile(null);
      setLinked("");
      setSent(true); // shown under the box: a toast would sit on top of the Send button
      router.refresh();
    });

  const linkedLabel = resources.find((r) => r.id === linked)?.label;

  return (
    <div className="flex flex-col gap-2">
      <div className="rounded-lg border border-input bg-surface focus-within:border-brand-600 focus-within:shadow-[var(--ring-focus)]">
        <label htmlFor="reply" className="sr-only">
          Your answer
        </label>
        <Textarea
          id="reply"
          rows={4}
          value={body}
          onChange={(e) => {
            setBody(e.target.value);
            setSent(false);
          }}
          placeholder={`Write your answer. ${traineeFirstName} gets a notification when you send it.`}
          className="resize-none !border-0 !bg-transparent !shadow-none"
          maxLength={4000}
        />
        <div className="flex flex-wrap items-center gap-2 px-3 pb-3">
          <label
            className="inline-flex size-8 cursor-pointer items-center justify-center rounded-md text-tertiary hover:bg-inset hover:text-strong"
            title="Attach a file"
          >
            <Paperclip className="size-4" aria-hidden />
            <span className="sr-only">Attach a file</span>
            <input
              type="file"
              accept={ACCEPT_ATTR}
              className="sr-only"
              onChange={(e) => pick(e.target.files?.[0])}
              disabled={uploading || pending}
            />
          </label>
          <button
            type="button"
            onClick={() => setLinkOpen((o) => !o)}
            className="inline-flex size-8 items-center justify-center rounded-md text-tertiary hover:bg-inset hover:text-strong"
            aria-expanded={linkOpen}
            title="Link a lecture or item"
          >
            <Link2 className="size-4" aria-hidden />
            <span className="sr-only">Link a lecture or item</span>
          </button>
          {uploading && (
            <span className="text-caption text-muted">Uploading…</span>
          )}
          {file && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-2.5 py-1 text-caption font-semibold text-brand-600">
              <Paperclip className="size-3" aria-hidden /> {file.name}
              <button
                type="button"
                onClick={() => setFile(null)}
                aria-label={`Remove ${file.name}`}
              >
                <X className="size-3" aria-hidden />
              </button>
            </span>
          )}
          {linkedLabel && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-2.5 py-1 text-caption font-semibold text-brand-600">
              <Link2 className="size-3" aria-hidden /> {linkedLabel}
              <button
                type="button"
                onClick={() => setLinked("")}
                aria-label="Remove linked item"
              >
                <X className="size-3" aria-hidden />
              </button>
            </span>
          )}
          <Button
            className="ml-auto"
            onClick={send}
            loading={pending}
            disabled={pending || uploading || body.trim().length < 2}
            icon={<Send className="size-4" aria-hidden />}
          >
            Send reply
          </Button>
        </div>
        {linkOpen && (
          <div className="border-t border-subtle px-3 py-3">
            <label className="flex flex-col gap-1.5 text-caption font-semibold text-label">
              Link an item from {traineeFirstName}'s program
              <Select
                value={linked}
                onChange={(e) => setLinked(e.target.value)}
              >
                <option value="">Choose an item</option>
                {resources.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.label}
                  </option>
                ))}
              </Select>
            </label>
          </div>
        )}
      </div>
      <p role="status" className="text-body font-medium text-success">
        {sent && `Reply sent. ${traineeFirstName} has been notified.`}
      </p>
      {error && (
        <p role="alert" className="text-body font-medium text-error">
          {error}
        </p>
      )}
    </div>
  );
}

const REASONS = [
  "Needs admin access",
  "Video or content problem",
  "Another trainer knows this topic better",
  "I'm away and can't reply in time",
];

/** Reassign modal (Figma 1267:3858). The audit log records it and the trainee is told. */
export function ReassignButton({
  queryId,
  backHref = "/train/queries",
  title,
  meta,
  people,
}: {
  queryId: string;
  /** where to go after reassigning */
  backHref?: string;
  title: string;
  meta: string;
  people: { id: string; label: string }[];
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [to, setTo] = useState("");
  const [reason, setReason] = useState(REASONS[0]!);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const submit = () =>
    start(async () => {
      setError(null);
      const res = await reassignQuery({
        queryId,
        toUserId: to,
        reason,
        note: note || undefined,
      });
      if (!res.ok) return setError(res.error ?? "Couldn't reassign the query.");
      setOpen(false);
      toast({
        tone: "success",
        message: "Query reassigned. The trainee has been told.",
      });
      router.push(backHref);
      router.refresh();
    });

  return (
    <>
      <Button
        variant="secondary"
        onClick={() => setOpen(true)}
        icon={<Shuffle className="size-4" aria-hidden />}
      >
        Reassign
      </Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Reassign this query"
        description="Only when someone else is better placed to answer. The trainee is told who will reply."
        dirty={!!note}
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setOpen(false)}
              disabled={pending}
            >
              Cancel
            </Button>
            <Button
              onClick={submit}
              loading={pending}
              disabled={pending || !to}
            >
              Reassign
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <div className="rounded-md bg-inset px-4 py-3">
            <p className="text-body font-semibold text-primary">{title}</p>
            <p className="text-caption text-tertiary">{meta}</p>
          </div>
          <Field label="Reassign to">
            {(f) => (
              <Select {...f} value={to} onChange={(e) => setTo(e.target.value)}>
                <option value="">Choose a trainer or admin</option>
                {people.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Reason">
            {(f) => (
              <Select
                {...f}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              >
                {REASONS.map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Note (optional)">
            {(f) => (
              <Textarea
                {...f}
                rows={3}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={1000}
                placeholder="Anything the new owner should know"
              />
            )}
          </Field>
          <p className="rounded-md bg-warning-bg px-4 py-2.5 text-caption font-medium text-warning">
            Reassignments are recorded in the audit log.
          </p>
          {error && (
            <p role="alert" className="text-body font-medium text-error">
              {error}
            </p>
          )}
        </div>
      </Modal>
    </>
  );
}

/** "Mark answered" (Figma 1244:6885): closes a query that was answered somewhere else, without a written reply. */
export function MarkAnsweredButton({ queryId, traineeFirstName }: { queryId: string; traineeFirstName: string }) {
  const router = useRouter();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const confirm = () =>
    start(async () => {
      setError(null);
      const res = await markQueryAnswered(queryId);
      if (!res.ok) return setError(res.error ?? "Couldn't mark it answered.");
      setOpen(false);
      toast({ tone: "success", message: `Marked answered. ${traineeFirstName} has been told.` });
      router.refresh();
    });
  return (
    <>
      <Button variant="secondary" icon={<CheckCheck className="size-4" aria-hidden />} onClick={() => setOpen(true)}>
        Mark answered
      </Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Mark answered without a reply?"
        description={`Use this when you answered ${traineeFirstName} somewhere else, like in a session. ${traineeFirstName} is told and can still ask a follow-up.`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button onClick={confirm} loading={pending}>
              Mark answered
            </Button>
          </>
        }
      >
        {error ? (
          <p role="alert" className="text-body font-medium text-error">
            {error}
          </p>
        ) : null}
      </Modal>
    </>
  );
}
