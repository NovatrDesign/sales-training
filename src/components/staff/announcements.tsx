"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Megaphone, Pencil, Plus, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, EmptyState, PageHeader } from "@/components/ui/card";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { useUndoDelete, useUndoHiddenSet } from "@/components/ui/undo";
import { BODY_MAX, LABEL_MAX, LINK_PAGES, TITLE_MAX } from "@/lib/announcements";
import { addDaysYmd, formatYmd } from "@/lib/time";
import { saveAnnouncement } from "@/server/actions/announcements";
import type { BatchChoice, StaffAnnouncement } from "@/server/announcements";

const key = (id: string) => `announcement:${id}`;
const iconButton = "inline-flex size-8 shrink-0 items-center justify-center rounded-md text-tertiary hover:bg-inset hover:text-primary";

function when(a: StaffAnnouncement) {
  if (a.state === "scheduled") return `Shows from ${formatYmd(a.showOn)}`;
  if (a.state === "ended") return `${formatYmd(a.showOn)} to ${formatYmd(a.endsOn!)}`;
  return a.endsOn ? `Shown until ${formatYmd(a.endsOn)}` : "Shown until removed";
}

export function StaffAnnouncements({ items, batches, admin, mayPost, emailOn, today }: { items: StaffAnnouncement[]; batches: BatchChoice[]; admin: boolean; mayPost: boolean; emailOn: boolean; today: string }) {
  const [form, setForm] = useState<StaffAnnouncement | "new" | null>(null);
  const hidden = useUndoHiddenSet();
  const undo = useUndoDelete();
  const list = items.filter((a) => !hidden.has(key(a.id)));
  const canPost = mayPost && (admin || batches.length > 0);
  return (
    <>
      <PageHeader
        title="Announcements"
        subtitle={mayPost ? `Messages at the top of trainees' Dashboards, for ${admin ? "any batch or everyone" : "your batches"}.` : "An admin has turned off posting for trainers. You can still read what your trainees get."}
        actions={
          canPost && (
            <Button icon={<Plus className="size-4" aria-hidden />} onClick={() => setForm("new")}>
              New announcement
            </Button>
          )
        }
      />
      <Card>
        {list.length ? (
          <ul>
            {list.map((a) => (
              <li key={a.id} className="flex flex-wrap items-start gap-x-4 gap-y-2 border-t border-subtle py-4 first:border-0 first:pt-0 last:pb-0">
                <div className="min-w-0 flex-[1_1_260px]">
                  <p className="text-body-strong font-semibold text-primary [overflow-wrap:anywhere]">{a.title}</p>
                  <p className="mt-0.5 line-clamp-2 whitespace-pre-wrap text-body text-secondary [overflow-wrap:anywhere]">{a.body}</p>
                  <p className="mt-1.5 text-caption text-tertiary">{[a.audience, when(a), `By ${a.author}`, a.email && "Emailed too"].filter(Boolean).join(" · ")}</p>
                </div>
                <div className="flex items-center gap-2">
                  {a.important && <Badge tone="warning">Important</Badge>}
                  {a.state === "scheduled" ? (
                    <Badge tone="neutral">Scheduled</Badge>
                  ) : (
                    <>
                      {a.state === "ended" && <Badge tone="neutral">Ended</Badge>}
                      <Badge tone={a.seen ? "success" : "neutral"}>
                        Seen by {a.seen} of {a.total}
                      </Badge>
                    </>
                  )}
                  {a.canChange && (
                    <span className="flex">
                      <button type="button" className={iconButton} aria-label={`Edit ${a.title}`} onClick={() => setForm(a)}>
                        <Pencil className="size-4" aria-hidden />
                      </button>
                      <button type="button" className={iconButton} aria-label={`Remove ${a.title}`} onClick={() => undo({ key: key(a.id), op: { kind: "announcement", announcementId: a.id }, message: "Announcement removed." })}>
                        <Trash2 className="size-4" aria-hidden />
                      </button>
                    </span>
                  )}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            icon={Megaphone}
            sketch="peek"
            title="No announcements yet"
            body={canPost ? "Use one for a schedule change, a holiday or a reminder. Trainees see it at the top of their Dashboard." : mayPost ? "You can post one once you're a trainer on a batch." : "Announcements for your batches show here."}
          />
        )}
      </Card>
      {form && <AnnouncementForm key={form === "new" ? "new" : form.id} old={form === "new" ? null : form} batches={batches} admin={admin} emailOn={emailOn} today={today} onClose={() => setForm(null)} />}
    </>
  );
}

const WEB = "web";

function AnnouncementForm({ old, batches, admin, emailOn, today, onClose }: { old: StaffAnnouncement | null; batches: BatchChoice[]; admin: boolean; emailOn: boolean; today: string; onClose: () => void }) {
  const router = useRouter();
  const { toast } = useToast();
  const started = !!old && old.state !== "scheduled";
  const page = LINK_PAGES.some((p) => p.href === old?.linkUrl);
  const [first] = useState({
    title: old?.title ?? "",
    body: old?.body ?? "",
    opens: !old?.linkUrl ? "" : page ? old.linkUrl : WEB,
    web: old?.linkUrl && !page ? old.linkUrl : "",
    linkLabel: old?.linkLabel ?? "",
    important: old?.important ?? false,
    email: old?.email ?? false,
    everyone: old?.everyone ?? false,
    batchIds: old?.batchIds ?? (batches.length === 1 && !admin ? [batches[0]!.id] : []),
    showOn: old?.showOn ?? today,
    endsOn: old ? (old.endsOn ?? "") : addDaysYmd(today, 7),
  });
  const [v, setV] = useState(first);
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
  const toggle = (id: string, on: boolean) => set({ everyone: false, batchIds: on ? [...v.batchIds, id] : v.batchIds.filter((x) => x !== id) });

  const save = () => {
    if (v.opens === WEB && !v.web.trim()) return setError({ field: "linkUrl", text: "Paste the link, or choose “No button”." });
    start(async () => {
      const r = await saveAnnouncement(old?.id ?? null, {
        title: v.title,
        body: v.body,
        linkUrl: v.opens === WEB ? v.web : v.opens,
        linkLabel: v.opens ? v.linkLabel : "",
        important: v.important,
        email: v.email,
        everyone: v.everyone,
        batchIds: v.everyone ? [] : v.batchIds,
        showOn: v.showOn,
        endsOn: v.endsOn || null,
      }).catch(() => ({ ok: false as const, error: "That couldn't be saved. Check your connection and try again.", field: "" }));
      if (!r.ok) return setError({ field: r.field ?? "", text: r.error });
      toast({ tone: "success", message: old ? "Announcement updated." : v.showOn > today ? `Announcement scheduled for ${formatYmd(v.showOn)}.` : "Announcement posted." });
      onClose();
      router.refresh();
    });
  };
  const known = ["title", "body", "linkUrl", "linkLabel", "batchIds", "showOn", "endsOn"];

  return (
    <Modal
      open
      onClose={onClose}
      size="md"
      dirty={JSON.stringify(v) !== JSON.stringify(first)}
      title={old ? "Edit announcement" : "New announcement"}
      description={started ? "Trainees see the new text straight away. Nobody is notified again." : "Trainees get a notification on the first day."}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button onClick={save} loading={pending}>
            {old ? "Save" : v.showOn > today ? "Schedule" : "Post"}
          </Button>
        </>
      }
    >
      <div ref={fields} className="flex flex-col gap-5">
        <Field label="Title" error={err("title")}>
          {(p) => <Input {...p} value={v.title} maxLength={TITLE_MAX} onChange={(e) => set({ title: e.target.value })} />}
        </Field>
        <Field label="Message" error={err("body")}>
          {(p) => <Textarea {...p} value={v.body} maxLength={BODY_MAX} rows={4} onChange={(e) => set({ body: e.target.value })} />}
        </Field>
        <fieldset>
          <legend className="text-body font-medium text-body">Who sees it</legend>
          <div className="mt-2 flex flex-col gap-2.5">
            {admin && <Checkbox label="All trainees" checked={v.everyone} onChange={(e) => set({ everyone: e.target.checked, batchIds: [] })} />}
            {batches.length > 0 && (
              <div className="flex max-h-[184px] flex-col gap-2.5 overflow-y-auto rounded-lg border border-divider p-3.5">
                {batches.map((b) => (
                  <Checkbox
                    key={b.id}
                    checked={!v.everyone && v.batchIds.includes(b.id)}
                    onChange={(e) => toggle(b.id, e.target.checked)}
                    label={
                      <span className="min-w-0">
                        {b.name} <span className="text-tertiary">· {b.program}</span>
                      </span>
                    }
                  />
                ))}
              </div>
            )}
          </div>
          {err("batchIds") && (
            <p role="alert" className="mt-1.5 text-caption font-medium text-error">
              {err("batchIds")}
            </p>
          )}
        </fieldset>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="First day" error={err("showOn")} hint={started ? "Already showing, so this stays the same." : undefined}>
            {(p) => <Input {...p} type="date" min={started ? undefined : today} value={v.showOn} disabled={started} onChange={(e) => set({ showOn: e.target.value })} />}
          </Field>
          <Field label="Last day (optional)" error={err("endsOn")} hint="Leave it empty to show it until you remove it.">
            {(p) => <Input {...p} type="date" min={v.showOn > today ? v.showOn : today} value={v.endsOn} onChange={(e) => set({ endsOn: e.target.value })} />}
          </Field>
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Button">
            {(p) => (
              <Select {...p} value={v.opens} onChange={(e) => set({ opens: e.target.value })}>
                <option value="">No button</option>
                {LINK_PAGES.map((x) => (
                  <option key={x.href} value={x.href}>
                    Opens {x.label}
                  </option>
                ))}
                <option value={WEB}>Opens a web link</option>
              </Select>
            )}
          </Field>
          {v.opens && (
            <Field label="Button text" error={err("linkLabel")}>
              {(p) => <Input {...p} value={v.linkLabel} maxLength={LABEL_MAX} placeholder="Open" onChange={(e) => set({ linkLabel: e.target.value })} />}
            </Field>
          )}
        </div>
        {v.opens === WEB && (
          <Field label="Web link" error={err("linkUrl")}>
            {(p) => <Input {...p} type="url" value={v.web} placeholder="https://" onChange={(e) => set({ web: e.target.value })} />}
          </Field>
        )}
        <div className="flex flex-col gap-2.5">
          <Checkbox label="Mark as important" checked={v.important} onChange={(e) => set({ important: e.target.checked })} />
          {emailOn && !started && <Checkbox label="Also send it by email" checked={v.email} onChange={(e) => set({ email: e.target.checked })} />}
        </div>
        {error && !known.includes(error.field) && (
          <p role="alert" className="text-body font-medium text-error">
            {error.text}
          </p>
        )}
      </div>
    </Modal>
  );
}
