"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { Lock, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Textarea } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { useUndoDelete, useUndoHiddenSet } from "@/components/ui/undo";
import { formatClock } from "@/lib/time";
import { inOrder, NOTE_MAX, videoControls, type VideoNote } from "@/lib/video-notes";
import { addVideoNote, editVideoNote } from "@/server/actions/video-notes";

export const noteKey = (id: string) => `note:${id}`;
const iconButton = "inline-flex size-7 shrink-0 items-center justify-center rounded-md text-tertiary hover:bg-inset hover:text-primary";
export const timeChip = "inline-flex h-6 shrink-0 items-center rounded-md bg-brand-50 px-2 text-caption font-semibold tabular-nums text-brand-600";

/** "My notes" beside a video. A note keeps the moment its writer started typing; its time jumps the video there. */
export function VideoNotes({ activityId, initial, startAt }: { activityId: string; initial: VideoNote[]; startAt: number }) {
  const [notes, setNotes] = useState(initial);
  const [text, setText] = useState("");
  const [editing, setEditing] = useState<VideoNote | null>(null);
  const [now, setNow] = useState(startAt);
  // held from the first letter, so the time doesn't run on while they write
  const [held, setHeld] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const box = useRef<HTMLTextAreaElement>(null);
  const remove = useUndoDelete();
  const hidden = useUndoHiddenSet();
  const { toast } = useToast();

  useEffect(() => {
    const tick = setInterval(() => {
      const c = videoControls(activityId);
      if (c) setNow(Math.floor(c.time()));
    }, 500);
    return () => clearInterval(tick);
  }, [activityId]);

  const reset = () => {
    setEditing(null);
    setText("");
    setHeld(null);
    setError(null);
  };
  const type = (v: string) => {
    setError(null);
    setText(v);
    if (editing) return;
    if (!v.trim()) setHeld(null);
    else if (held == null) setHeld(Math.floor(videoControls(activityId)?.time() ?? now));
  };
  const save = () => {
    if (!text.trim()) {
      setError("Write something first.");
      box.current?.focus();
      return;
    }
    start(async () => {
      const failed = { ok: false as const, error: "That couldn't be saved. Check your connection and try again." };
      const r = await (editing ? editVideoNote(editing.id, text) : addVideoNote(activityId, held ?? now, text)).catch(() => failed);
      if (!r.ok) return setError(r.error);
      setNotes((ns) => inOrder([...ns.filter((n) => n.id !== r.note.id), r.note]));
      toast({ tone: "success", message: editing ? "Note updated." : `Note saved at ${formatClock(r.note.seconds)}.` });
      reset();
    });
  };

  const shown = notes.filter((n) => !hidden.has(noteKey(n.id)));
  return (
    <section className="rounded-xl border border-subtle bg-surface p-5 lg:p-6" aria-labelledby="notes-title">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h2 id="notes-title" className="flex items-center gap-2.5 text-title-sm font-bold text-primary">
          <span className="h-[18px] w-[3px] rounded-full bg-brand-600" aria-hidden />
          My notes
        </h2>
        <span className="inline-flex items-center gap-1 text-caption text-tertiary">
          <Lock className="size-3.5" aria-hidden /> Only you see these
        </span>
      </div>
      <form
        className="mt-4"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <Field label={editing ? `Edit note at ${formatClock(editing.seconds)}` : `New note at ${formatClock(held ?? now)}`} error={error}>
          {(p) => <Textarea {...p} ref={box} value={text} onChange={(e) => type(e.target.value)} maxLength={NOTE_MAX} rows={3} placeholder="Write a note" className="min-h-[72px]" readOnly={pending} />}
        </Field>
        <div className="mt-2.5 flex gap-2">
          <Button type="submit" size="sm" loading={pending}>
            {editing ? "Save" : "Add note"}
          </Button>
          {editing && (
            <Button size="sm" variant="secondary" onClick={reset} disabled={pending}>
              Cancel
            </Button>
          )}
        </div>
      </form>
      {shown.length > 0 && (
        <ul className="mt-4 max-h-[420px] overflow-y-auto">
          {shown.map((n) => (
            <li key={n.id} className="flex items-start gap-2.5 border-t border-subtle py-3">
              <button type="button" onClick={() => videoControls(activityId)?.seek(n.seconds)} aria-label={`Go to ${formatClock(n.seconds)} in the video`} className={`${timeChip} hover:underline`}>
                {formatClock(n.seconds)}
              </button>
              <p className="min-w-0 flex-1 whitespace-pre-wrap pt-0.5 text-body text-secondary [overflow-wrap:anywhere]">{n.body}</p>
              <span className="flex">
                <button
                  type="button"
                  aria-label={`Edit note at ${formatClock(n.seconds)}`}
                  className={iconButton}
                  disabled={pending}
                  onClick={() => {
                    setEditing(n);
                    setText(n.body);
                    setHeld(null);
                    setError(null);
                    box.current?.focus();
                  }}
                >
                  <Pencil className="size-3.5" aria-hidden />
                </button>
                <button
                  type="button"
                  aria-label={`Delete note at ${formatClock(n.seconds)}`}
                  className={iconButton}
                  disabled={pending}
                  onClick={() => {
                    if (editing?.id === n.id) reset();
                    remove({ key: noteKey(n.id), op: { kind: "note", noteId: n.id }, message: "Note deleted.", after: () => setNotes((ns) => ns.filter((x) => x.id !== n.id)) });
                  }}
                >
                  <Trash2 className="size-3.5" aria-hidden />
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
      {shown.length > 0 && (
        <Link href="/learn/notes" className="mt-3 inline-block text-body font-semibold text-brand-600 hover:underline">
          See all my notes
        </Link>
      )}
    </section>
  );
}
