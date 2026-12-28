"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { FolderOpen, Pencil, Plus, Trash2, Upload } from "lucide-react";
import { KindIcon } from "@/components/library/kind-icon";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, EmptyState, PageHeader } from "@/components/ui/card";
import { Checkbox, Field, Input, Select, Textarea, Toggle } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { useUndoDelete, useUndoHiddenSet } from "@/components/ui/undo";
import { cn } from "@/lib/cn";
import { CATEGORY_MAX, categoryList, KIND_LABEL, needsDownload, OTHER, RESOURCE_BODY_MAX, RESOURCE_CATEGORIES, RESOURCE_TITLE_MAX, searchResources, type ResourceAudience } from "@/lib/resources";
import { uploadFile } from "@/lib/upload-client";
import { ACCEPT_ATTR, ALLOWED_LABEL, checkFile } from "@/lib/uploads";
import { saveResource } from "@/server/actions/resources";
import type { BatchChoice } from "@/server/announcements";
import type { StaffResource } from "@/server/resources";

const key = (id: string) => `resource:${id}`;
const iconButton = "inline-flex size-8 shrink-0 items-center justify-center rounded-md text-tertiary hover:bg-inset hover:text-primary";

/** Trainers and admins: everything in the library, and adding to it. */
export function ManageLibrary({ items, batches, mayAdd, blobEnabled }: { items: StaffResource[]; batches: BatchChoice[]; mayAdd: boolean; blobEnabled: boolean }) {
  const [form, setForm] = useState<StaffResource | "new" | null>(null);
  const [q, setQ] = useState("");
  const hidden = useUndoHiddenSet();
  const undo = useUndoDelete();
  const list = items.filter((r) => !hidden.has(key(r.id)));
  const found = searchResources(list, q);
  return (
    <>
      <PageHeader
        title="Resource library"
        subtitle="Scripts, brochures, price lists and templates people can come back to."
        actions={
          mayAdd && (
            <Button icon={<Plus className="size-4" aria-hidden />} onClick={() => setForm("new")}>
              Add to library
            </Button>
          )
        }
      />
      <Card>
        {list.length > 5 && (
          <div className="mb-4 max-w-[360px]">
            <Input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search the library" aria-label="Search the library" />
          </div>
        )}
        {!list.length ? (
          <EmptyState icon={FolderOpen} sketch="peek" title="Nothing in the library yet" body="Trainees don't see the library in their menu until there's something in it for them." />
        ) : !found.length ? (
          <p className="text-body text-secondary">Nothing matches your search.</p>
        ) : (
          <ul>
            {found.map((r) => (
              <li key={r.id} className="flex flex-wrap items-start gap-x-4 gap-y-2 border-t border-subtle py-4 first:border-0 first:pt-0 last:pb-0">
                <div className="flex min-w-0 flex-[1_1_260px] items-start gap-3">
                  <KindIcon kind={r.kind} />
                  <div className="min-w-0">
                    <Link href={`/train/resources/${r.id}`} prefetch={false} className="text-body-strong font-semibold text-primary [overflow-wrap:anywhere] hover:text-brand-600 hover:underline">
                      {r.title}
                    </Link>
                    {r.description && <p className="mt-0.5 text-body text-secondary [overflow-wrap:anywhere]">{r.description}</p>}
                    <p className="mt-1 text-caption text-tertiary">{[r.category, KIND_LABEL[r.kind], r.who, `Updated ${r.updated}`, `By ${r.author}`].join(" · ")}</p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {r.fileUrl && r.audience !== "trainers" && (needsDownload(r.fileUrl) && !r.allowDownload ? <Badge tone="warning">Needs a PDF</Badge> : <Badge tone="neutral">{r.allowDownload ? "Download allowed" : "View only"}</Badge>)}
                  {r.audience !== "trainers" && (
                    <Badge tone={r.openedBy ? "success" : "neutral"}>
                      Opened by {r.openedBy} {r.openedBy === 1 ? "trainee" : "trainees"}
                    </Badge>
                  )}
                  {mayAdd && r.canChange && (
                    <span className="flex">
                      <button type="button" className={iconButton} aria-label={`Edit ${r.title}`} onClick={() => setForm(r)}>
                        <Pencil className="size-4" aria-hidden />
                      </button>
                      <button type="button" className={iconButton} aria-label={`Remove ${r.title}`} onClick={() => undo({ key: key(r.id), op: { kind: "resource", resourceId: r.id }, message: "Removed from the library." })}>
                        <Trash2 className="size-4" aria-hidden />
                      </button>
                    </span>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
      {form && <ResourceForm key={form === "new" ? "new" : form.id} old={form === "new" ? null : form} batches={batches} categories={categoryList(items.map((r) => r.category))} blobEnabled={blobEnabled} onClose={() => setForm(null)} />}
    </>
  );
}

function ResourceForm({ old, batches, categories, blobEnabled, onClose }: { old: StaffResource | null; batches: BatchChoice[]; categories: string[]; blobEnabled: boolean; onClose: () => void }) {
  const router = useRouter();
  const { toast } = useToast();
  const [first] = useState({
    title: old?.title ?? "",
    description: old?.description ?? "",
    category: old?.category ?? RESOURCE_CATEGORIES[0]!,
    source: (old?.linkUrl ? "link" : "file") as "file" | "link",
    fileUrl: old?.fileUrl ?? "",
    fileName: old?.fileName ?? "",
    linkUrl: old?.linkUrl ?? "",
    audience: old?.audience ?? ("everyone" as ResourceAudience),
    allowDownload: old?.allowDownload ?? false,
    batchIds: old?.batchIds ?? [],
  });
  const [v, setV] = useState(first);
  /** what they write when the category is "Other" */
  const [own, setOwn] = useState("");
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<{ field: string; text: string } | null>(null);
  const [pending, start] = useTransition();
  const fields = useRef<HTMLDivElement>(null);
  // the form scrolls on small screens, so bring the message into view
  useEffect(() => {
    if (error) fields.current?.querySelector('[role="alert"]')?.scrollIntoView({ block: "center" });
  }, [error]);
  const set = (patch: Partial<typeof v>) => {
    setV((x) => ({ ...x, ...patch }));
    setError(null);
  };
  const err = (field: string) => (error?.field === field ? error.text : null);
  const known = ["title", "description", "category", "fileUrl", "linkUrl", "audience", "batchIds"];
  const uploading = progress != null;

  const pick = async (file: File) => {
    const problem = checkFile(file);
    if (problem) return setError({ field: "fileUrl", text: problem });
    setError(null);
    setProgress(0);
    try {
      const up = await uploadFile(file, "content", { blobEnabled, onProgress: (p) => setProgress(Math.round(p)) });
      setV((x) => ({ ...x, fileUrl: up.url, fileName: up.name, title: x.title.trim() ? x.title : up.name.replace(/\.[^.]+$/, "").slice(0, RESOURCE_TITLE_MAX) }));
    } catch (e) {
      setError({ field: "fileUrl", text: (e as Error).message });
    } finally {
      setProgress(null);
    }
  };
  const save = () =>
    start(async () => {
      const r = await saveResource(old?.id ?? null, { ...v, category: v.category === OTHER ? own : v.category }).catch(() => ({ ok: false as const, error: "That couldn't be saved. Check your connection and try again.", field: "" }));
      if (!r.ok) return setError({ field: r.field ?? "", text: r.error });
      toast({ tone: "success", message: old ? "Library updated." : "Added to the library." });
      onClose();
      router.refresh();
    });

  return (
    <Modal
      open
      onClose={onClose}
      size="md"
      dirty={uploading || !!own.trim() || JSON.stringify(v) !== JSON.stringify(first)}
      title={old ? "Edit" : "Add to library"}
      description={old ? "Replace the file here to give everyone the new version." : undefined}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button onClick={save} loading={pending} disabled={uploading}>
            {old ? "Save" : "Add"}
          </Button>
        </>
      }
    >
      <div ref={fields} className="flex flex-col gap-5">
        <fieldset>
          <legend className="text-body font-medium text-body">What is it?</legend>
          <div className="mt-2 flex gap-5">
            {(["file", "link"] as const).map((x) => (
              <label key={x} className="inline-flex cursor-pointer items-center gap-2 text-body text-body">
                <input type="radio" name="source" checked={v.source === x} onChange={() => set({ source: x })} disabled={uploading} className="size-4 accent-[var(--brand-600)]" />
                {x === "file" ? "A file" : "A web link"}
              </label>
            ))}
          </div>
        </fieldset>
        {v.source === "file" ? (
          <Field label="File" error={err("fileUrl")} hint={`${ALLOWED_LABEL}.`}>
            {(f) => (
              <div className="flex flex-wrap items-center gap-3">
                <label className={cn("inline-flex cursor-pointer items-center gap-2 rounded-md border border-input px-4 py-2 text-body font-semibold text-strong hover:bg-inset focus-within:shadow-[var(--ring-focus)]", uploading && "opacity-50")}>
                  <Upload className="size-4" aria-hidden />
                  {uploading ? `Uploading ${progress}%` : v.fileUrl ? "Replace file" : "Upload file"}
                  <input
                    {...f}
                    type="file"
                    accept={ACCEPT_ATTR}
                    className="sr-only"
                    disabled={uploading}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = "";
                      if (file) void pick(file);
                    }}
                  />
                </label>
                {v.fileUrl && <span className="min-w-0 text-body text-secondary [overflow-wrap:anywhere]">{v.fileName || "Current file"}</span>}
              </div>
            )}
          </Field>
        ) : (
          <Field label="Web link" error={err("linkUrl")} hint="Google Drive or YouTube, so it opens inside the portal. In Drive, share it with the people who need it, and turn off downloads there if you don't want copies made.">
            {(f) => <Input {...f} type="url" value={v.linkUrl} placeholder="https://" onChange={(e) => set({ linkUrl: e.target.value })} />}
          </Field>
        )}
        <Field label="Name" error={err("title")}>
          {(f) => <Input {...f} value={v.title} maxLength={RESOURCE_TITLE_MAX} onChange={(e) => set({ title: e.target.value })} />}
        </Field>
        <Field label="Description (optional)" error={err("description")}>
          {(f) => <Textarea {...f} value={v.description} maxLength={RESOURCE_BODY_MAX} rows={2} className="min-h-[64px]" onChange={(e) => set({ description: e.target.value })} />}
        </Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Category" error={v.category === OTHER ? null : err("category")}>
            {(f) => (
              <Select {...f} value={v.category} onChange={(e) => set({ category: e.target.value })}>
                {categories.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Who can open it" error={err("audience")}>
            {(f) => (
              <Select {...f} value={v.audience} onChange={(e) => set({ audience: e.target.value as ResourceAudience })}>
                <option value="everyone">Everyone</option>
                <option value="batches">Chosen batches</option>
                <option value="trainers">Trainers and admins only</option>
              </Select>
            )}
          </Field>
          {v.category === OTHER && (
            <Field label="Your own category (optional)" error={err("category")} hint="It joins the list for next time." className="sm:col-span-2">
              {(f) => (
                <Input
                  {...f}
                  value={own}
                  maxLength={CATEGORY_MAX}
                  placeholder="For example, Case studies"
                  onChange={(e) => {
                    setOwn(e.target.value);
                    setError(null);
                  }}
                />
              )}
            </Field>
          )}
        </div>
        {v.source === "file" && (
          <div className="flex items-center justify-between gap-4 rounded-lg border border-divider px-4 py-3.5">
            <span className="min-w-0">
              <span className="block text-body font-semibold text-primary">Allow download</span>
              <span className="mt-0.5 block text-caption text-tertiary">{v.allowDownload ? "Trainees can view it in the portal and keep a copy." : "Off: trainees can only view it in the portal."}</span>
            </span>
            <Toggle label="Allow download" checked={v.allowDownload} onChange={(on) => set({ allowDownload: on })} />
          </div>
        )}
        {v.audience === "batches" && (
          <fieldset>
            <legend className="text-body font-medium text-body">Batches</legend>
            {batches.length ? (
              <div className="mt-2 flex max-h-[184px] flex-col gap-2.5 overflow-y-auto rounded-lg border border-divider p-3.5">
                {batches.map((b) => (
                  <Checkbox
                    key={b.id}
                    checked={v.batchIds.includes(b.id)}
                    onChange={(e) => set({ batchIds: e.target.checked ? [...v.batchIds, b.id] : v.batchIds.filter((x) => x !== b.id) })}
                    label={
                      <span className="min-w-0">
                        {b.name} <span className="text-tertiary">· {b.program}</span>
                      </span>
                    }
                  />
                ))}
              </div>
            ) : (
              <p className="mt-2 text-body text-tertiary">You&apos;re not a trainer on any batch yet.</p>
            )}
            {err("batchIds") && (
              <p role="alert" className="mt-1.5 text-caption font-medium text-error">
                {err("batchIds")}
              </p>
            )}
          </fieldset>
        )}
        {error && !known.includes(error.field) && (
          <p role="alert" className="text-body font-medium text-error">
            {error.text}
          </p>
        )}
      </div>
    </Modal>
  );
}
