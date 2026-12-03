"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Lightbulb, MessageSquarePlus, Paperclip, X } from "lucide-react";
import Link from "next/link";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/form";
import { CategoryTag } from "@/components/ui/badge";
import { useToast } from "@/components/ui/toast";
import { createQuery, similarQueries } from "@/server/actions/queries";
import type { Category } from "@/lib/categories";
import type { SubmissionFile } from "@/db/schema";
import { ACCEPT_ATTR, checkFile } from "@/lib/uploads";

export type AboutItem = { id: string; title: string; label: string; category: Category };

/** Ask a new question (Handoff 1265:2930). Also opened from any item with "About" pre-filled. */
export function AskQueryButton({ about, variant = "secondary", label = "Raise a query", blobEnabled = false }: { about?: AboutItem; variant?: "primary" | "secondary"; label?: string; blobEnabled?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant={variant} icon={<MessageSquarePlus className="size-4" aria-hidden />} onClick={() => setOpen(true)}>
        {label}
      </Button>
      {open && <AskQueryModal about={about} onClose={() => setOpen(false)} blobEnabled={blobEnabled} />}
    </>
  );
}

function AskQueryModal({ about, onClose, blobEnabled }: { about?: AboutItem; onClose: () => void; blobEnabled: boolean }) {
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [file, setFile] = useState<SubmissionFile | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [similar, setSimilar] = useState<{ id: string; title: string; openable: boolean }[]>([]);
  const [pending, start] = useTransition();
  const [uploading, setUploading] = useState(false);
  const router = useRouter();
  const { toast } = useToast();

  useEffect(() => {
    if (title.trim().length < 6) return setSimilar([]);
    const t = setTimeout(() => similarQueries(title, about?.id).then(setSimilar).catch(() => {}), 400);
    return () => clearTimeout(t);
  }, [title, about?.id]);

  const attach = async (f: File) => {
    const problem = checkFile(f);
    if (problem) return setErrors({ attachment: problem });
    setUploading(true);
    try {
      if (blobEnabled) {
        const { upload } = await import("@vercel/blob/client");
        const b = await upload(`queries/${f.name}`, f, { access: "public", handleUploadUrl: "/api/uploads" });
        setFile({ name: f.name, size: f.size, url: b.url, contentType: f.type });
      } else {
        const fd = new FormData();
        fd.append("file", f);
        const r = await fetch("/api/uploads", { method: "POST", body: fd });
        const j = await r.json();
        if (!r.ok) throw new Error(j.error);
        setFile(j);
      }
      setErrors({});
    } catch (e) {
      setErrors({ attachment: (e as Error).message });
    } finally {
      setUploading(false);
    }
  };

  const submit = () =>
    start(async () => {
      const r = await createQuery({ activityId: about?.id ?? null, title, body, attachment: file });
      if (!r.ok) return setErrors({ [r.field ?? "form"]: r.error });
      toast({ tone: "success", message: "Query sent to your trainer." });
      onClose();
      router.push(`/learn/queries/${r.id}`);
    });

  return (
    <Modal
      open
      onClose={onClose}
      dirty={!!(title || body)}
      title="Ask a new question"
      description="Your trainer will reply here. You'll get a notification when they do."
      size="md"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} loading={pending} disabled={uploading}>
            Send question
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {about && (
          <div>
            <p className="mb-1.5 text-body font-medium text-body">About</p>
            <div className="flex items-center gap-2 rounded-md border border-divider bg-inset px-3 py-2.5">
              <CategoryTag category={about.category}>{about.label}</CategoryTag>
              <span className="truncate text-body font-medium text-strong">{about.title}</span>
            </div>
          </div>
        )}
        <Field label="Title" error={errors.title}>
          {(p) => <Input {...p} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. How do I handle a price objection on a renewal?" maxLength={140} />}
        </Field>
        {similar.length > 0 && (
          <div className="rounded-lg bg-info-bg p-3 text-body text-info" aria-live="polite">
            <p className="flex items-center gap-2 font-semibold">
              <Lightbulb className="size-4" aria-hidden /> Similar questions already answered
            </p>
            <ul className="mt-1.5 list-disc pl-6">
              {similar.map((q) => (
                <li key={q.id}>{q.openable ? <Link href={`/learn/queries/${q.id}`} className="underline">{q.title}</Link> : q.title}</li>
              ))}
            </ul>
          </div>
        )}
        <Field label="Details" error={errors.body}>
          {(p) => <Textarea {...p} value={body} onChange={(e) => setBody(e.target.value)} rows={5} placeholder="What did you try? Where did you get stuck?" maxLength={4000} />}
        </Field>
        <div>
          {file ? (
            <span className="inline-flex items-center gap-2 rounded-md border border-divider px-3 py-1.5 text-body">
              <Paperclip className="size-4 text-tertiary" aria-hidden /> {file.name}
              <button type="button" aria-label="Remove attachment" onClick={() => setFile(null)} className="text-tertiary hover:text-error">
                <X className="size-4" />
              </button>
            </span>
          ) : (
            <label className="inline-flex cursor-pointer items-center gap-2 text-body font-semibold text-brand-600 hover:underline">
              <Paperclip className="size-4" aria-hidden /> {uploading ? "Uploading…" : "Attach a file (optional)"}
              <input type="file" accept={ACCEPT_ATTR} className="sr-only" onChange={(e) => e.target.files?.[0] && attach(e.target.files[0])} />
            </label>
          )}
          {errors.attachment && <p className="mt-1 text-caption font-medium text-error" role="alert">{errors.attachment}</p>}
          {errors.form && <p className="mt-1 text-caption font-medium text-error" role="alert">{errors.form}</p>}
        </div>
      </div>
    </Modal>
  );
}
