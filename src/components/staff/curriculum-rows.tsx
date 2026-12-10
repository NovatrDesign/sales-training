"use client";

import Link from "next/link";
import { CalendarDays, GripVertical, Pencil, Trash2 } from "lucide-react";
import { createContext, useContext, useRef, useState, type DragEvent, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { untitledUnit } from "@/lib/units";
import { moveItem, moveSection, placeItem, placeSection, renameDay, renameSection } from "@/server/actions/programs";
import { useConfirm } from "@/components/ui/confirm";
import { useUndoDelete, useUndoHidden } from "@/components/ui/undo";

/*
 * The curriculum table's rows: drag an item or section by its grip (or focus the grip and press ↑/↓),
 * sections hang off their unit like branches, and edit/delete show when a row is hovered.
 */

type R = { ok: true } | { ok: false; error: string };
type Drag = { kind: "item"; id: string; dayId: string; sectionId: string | null; index: number } | { kind: "section"; id: string; dayId: string; index: number };

const Ctx = createContext<{ programId: string; drag: RefObject<Drag | null>; run: (fn: () => Promise<R>, ok?: string) => void; pending: boolean } | null>(null);

function useCurriculum() {
  const c = useContext(Ctx);
  if (!c) throw new Error("Curriculum rows need <CurriculumDnd>.");
  return c;
}

export function CurriculumDnd({ programId, children }: { programId: string; children: ReactNode }) {
  const router = useRouter();
  const { toast } = useToast();
  const [pending, start] = useTransition();
  const drag = useRef<Drag | null>(null);
  const run = (fn: () => Promise<R>, ok?: string) =>
    start(async () => {
      const r = await fn();
      if (!r.ok) return toast({ tone: "error", message: r.error });
      if (ok) toast({ tone: "success", message: ok });
      router.refresh();
    });
  return (
    <Ctx.Provider value={{ programId, drag, run, pending }}>
      <div className={cn(pending && "pointer-events-none opacity-70 transition-opacity")} aria-busy={pending}>
        {children}
      </div>
    </Ctx.Provider>
  );
}

/* ───────────── tree lines ───────────── */

/** Where the branch lines sit, in px from the row's left edge. */
export const TREE = { day: 24, section: 56 } as const;
type Trunk = { x: number; end?: boolean };

function Lines({ trunks, elbow }: { trunks: Trunk[]; elbow?: { from: number; to: number; y: number | string } }) {
  const y = elbow?.y ?? 0;
  const top = typeof y === "number" ? `${y}px` : y;
  return (
    <span aria-hidden className="pointer-events-none absolute inset-0">
      {trunks.map((t) => (
        <span key={t.x} className="absolute w-px bg-brand-500/35" style={{ left: t.x, top: 0, height: t.end && elbow ? top : "100%" }} />
      ))}
      {elbow && <span className="absolute h-px bg-brand-500/35" style={{ left: elbow.from, top, width: elbow.to - elbow.from }} />}
    </span>
  );
}

const iconBtn = "inline-flex size-7 items-center justify-center rounded-md text-tertiary hover:bg-inset hover:text-primary disabled:pointer-events-none disabled:opacity-30";
const hoverActions = "flex items-center justify-end gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 [@media(hover:none)]:opacity-100";

function Grip({ label, onKey, onStart, onEnd }: { label: string; onKey: (dir: "up" | "down") => void; onStart: (e: DragEvent<HTMLButtonElement>) => void; onEnd: () => void }) {
  return (
    <button
      type="button"
      draggable
      onDragStart={onStart}
      onDragEnd={onEnd}
      onKeyDown={(e: KeyboardEvent) => {
        if (e.key === "ArrowUp" || e.key === "ArrowDown") {
          e.preventDefault();
          onKey(e.key === "ArrowUp" ? "up" : "down");
        }
      }}
      className="relative z-[1] inline-flex size-7 cursor-grab items-center justify-center rounded-md text-tertiary hover:bg-surface hover:text-primary active:cursor-grabbing"
      aria-label={label}
      title="Drag to move, or press ↑ / ↓"
    >
      <GripVertical className="size-4" aria-hidden />
    </button>
  );
}

/** Drop marker above or below a row while something is dragged over it. */
function useDrop(accept: (d: Drag) => boolean, drop: (d: Drag, after: boolean) => void, halves = true) {
  const { drag } = useCurriculum();
  const [over, setOver] = useState<"before" | "after" | null>(null);
  return {
    over,
    props: {
      onDragOver: (e: DragEvent<HTMLTableRowElement>) => {
        const d = drag.current;
        if (!d || !accept(d)) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
        const r = e.currentTarget.getBoundingClientRect();
        setOver(halves && e.clientY > r.top + r.height / 2 ? "after" : "before");
      },
      onDragLeave: (e: DragEvent<HTMLTableRowElement>) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(null);
      },
      onDrop: (e: DragEvent<HTMLTableRowElement>) => {
        const d = drag.current;
        const where = over;
        setOver(null);
        if (!d || !accept(d)) return;
        e.preventDefault();
        drop(d, where === "after");
      },
    },
  };
}

const marker = (over: "before" | "after" | null) => (over === "before" ? "shadow-[inset_0_2px_0_0_var(--brand-500)]" : over === "after" ? "shadow-[inset_0_-2px_0_0_var(--brand-500)]" : "");

/* ───────────── item rows ───────────── */

export function ItemRow({
  activityId,
  title,
  dayId,
  sectionId,
  index,
  locked,
  dayLine,
  sectionLine,
  children,
}: {
  activityId: string;
  title: string;
  dayId: string;
  sectionId: string | null;
  /** position among the items of its group (the unit's loose items, or its section) */
  index: number;
  locked: boolean;
  /** the unit's branch: passes this row, ends at it, or is already over */
  dayLine: "through" | "end" | "none";
  /** the section's branch, for items inside a section */
  sectionLine: "through" | "end" | null;
  children: ReactNode;
}) {
  const ask = useConfirm();
  const { programId, drag, run } = useCurriculum();
  const undo = useUndoDelete();
  const gone = useUndoHidden(`item:${activityId}`);
  const row = useRef<HTMLTableRowElement>(null);
  const { over, props } = useDrop(
    (d) => d.kind === "item" && d.id !== activityId,
    (d, after) => {
      if (d.kind !== "item") return;
      let at = index + (after ? 1 : 0);
      if (d.dayId === dayId && d.sectionId === sectionId && d.index < at) at -= 1;
      if (d.dayId === dayId && d.sectionId === sectionId && d.index === at) return;
      run(() => placeItem(programId, d.id, dayId, sectionId, at));
    },
  );
  const inSection = sectionLine !== null;
  const y = 26;
  const trunks: Trunk[] = [];
  if (dayLine !== "none") trunks.push({ x: TREE.day, end: !inSection && dayLine === "end" });
  if (inSection) trunks.push({ x: TREE.section, end: sectionLine === "end" });
  const gripLeft = inSection ? 68 : 36;
  return (
    <tr ref={row} {...(locked ? {} : props)} className={cn("group border-b border-subtle align-top", marker(over), gone && "hidden")}>
      <td className="relative w-[104px] py-3" style={{ paddingLeft: gripLeft }}>
        <Lines trunks={trunks} elbow={{ from: inSection ? TREE.section : TREE.day, to: gripLeft + (locked ? 8 : 0), y }} />
        {locked ? (
          <span className="relative block size-7" aria-hidden />
        ) : (
          <Grip
            label={`Move ${title}`}
            onKey={(dir) => run(() => moveItem(programId, activityId, dir))}
            onStart={(e) => {
              drag.current = { kind: "item", id: activityId, dayId, sectionId, index };
              e.dataTransfer.effectAllowed = "move";
              e.dataTransfer.setData("text/plain", title);
              if (row.current) e.dataTransfer.setDragImage(row.current, 24, 24);
            }}
            onEnd={() => (drag.current = null)}
          />
        )}
      </td>
      {children}
      <td className="w-20 py-3 pr-4">
        {!locked && (
          <span className={hoverActions}>
            <Link href={`/train/programs/${programId}/items/${activityId}`} className={iconBtn} aria-label={`Edit ${title}`} title="Edit">
              <Pencil className="size-4" aria-hidden />
            </Link>
            <button
              type="button"
              className={cn(iconBtn, "hover:text-error")}
              onClick={async () => (await ask({ title: `Delete “${title}”?`, message: "It's removed from the draft. The published version isn't affected until you publish.", confirmLabel: "Delete", tone: "danger" })) && undo({ key: `item:${activityId}`, op: { kind: "item", programId, activityId }, message: `“${title}” deleted from the draft.` })}
              aria-label={`Delete ${title}`}
              title="Delete"
            >
              <Trash2 className="size-4" aria-hidden />
            </button>
          </span>
        )}
      </td>
    </tr>
  );
}

/** "No activities in this section yet." under an empty section, still on the branch. */
export function EmptySectionRow({ dayLine, cols, children }: { dayLine: "through" | "none"; cols: number; children: ReactNode }) {
  const trunks: Trunk[] = [{ x: TREE.section, end: true }];
  if (dayLine === "through") trunks.unshift({ x: TREE.day });
  return (
    <tr className="border-b border-subtle">
      <td colSpan={cols} className="relative py-3 pr-4 text-body text-tertiary" style={{ paddingLeft: 76 }}>
        <Lines trunks={trunks} elbow={{ from: TREE.section, to: 68, y: "50%" }} />
        {children}
      </td>
    </tr>
  );
}

/* ───────────── unit header ───────────── */

export function DayHeaderRow({
  dayId,
  label,
  title,
  description,
  itemCount,
  unit,
  locked,
  branches,
  cols,
  extra,
  links,
}: {
  dayId: string;
  label: string;
  title: string;
  description: string | null;
  itemCount: number;
  unit: string;
  locked: boolean;
  /** whether anything hangs below (draws the start of the branch) */
  branches: boolean;
  cols: number;
  extra?: ReactNode;
  links?: ReactNode;
}) {
  const ask = useConfirm();
  const { programId, run, pending } = useCurriculum();
  const undo = useUndoDelete();
  const gone = useUndoHidden(`day:${dayId}`);
  const [editing, setEditing] = useState(false);
  const untitled = /^untitled\b/i.test(title.trim());
  const [value, setValue] = useState(untitled ? "" : title);
  const [about, setAbout] = useState(description ?? "");
  const { over, props } = useDrop(
    (d) => d.kind === "item",
    (d) => d.kind === "item" && run(() => placeItem(programId, d.id, dayId, null, 0)),
    false,
  );
  return (
    <tr {...(locked ? {} : props)} className={cn("group border-b border-subtle bg-brand-25", marker(over), gone && "hidden")}>
      <td colSpan={cols} className="relative px-4 py-2.5">
        {branches && (
          <span aria-hidden className="pointer-events-none absolute w-px bg-brand-500/35" style={{ left: TREE.day, top: "calc(50% + 10px)", bottom: 0 }} />
        )}
        {editing ? (
          <form
            className="flex w-full max-w-2xl flex-col gap-2 pl-6"
            onSubmit={(e) => {
              e.preventDefault();
              run(() => renameDay(programId, dayId, value, about));
              setEditing(false);
            }}
          >
            <span className="flex items-center gap-2">
              <span className="shrink-0 text-body font-semibold text-brand-600">{label} ·</span>
              <Input value={value} onChange={(e) => setValue(e.target.value)} className="h-8 flex-1" aria-label={`${label} title`} placeholder={`${unit} title, e.g. Objection handling`} autoFocus maxLength={120} />
            </span>
            <Textarea
              value={about}
              onChange={(e) => setAbout(e.target.value)}
              rows={2}
              maxLength={400}
              aria-label={`${label} description`}
              placeholder={`Optional: what trainees learn in this ${unit.toLowerCase()}. Shown at the top of it in the Training Studio.`}
            />
            <span className="flex gap-2">
              <Button type="submit" size="sm" loading={pending}>
                Save
              </Button>
              <Button type="button" size="sm" variant="tertiary" onClick={() => (setEditing(false), setValue(untitled ? "" : title), setAbout(description ?? ""))}>
                Cancel
              </Button>
            </span>
          </form>
        ) : (
          <span className="flex items-center gap-2">
            <CalendarDays className="relative size-4 shrink-0 text-brand-600" aria-hidden />
            <span className="flex min-w-0 flex-col">
              <span className="text-body font-semibold text-brand-600">
                {label} · {untitled ? <span className="font-normal italic text-tertiary">{untitledUnit(unit)}</span> : <span className={locked ? "text-primary" : undefined}>{title}</span>}
              </span>
              {description && <span className="mt-0.5 line-clamp-2 text-caption font-normal text-tertiary">{description}</span>}
            </span>
            {extra}
            {!locked && (
              <span className="ml-auto flex items-center gap-4">
                {links}
                <span className={cn(hoverActions, "w-[60px]")}>
                  <button type="button" className={iconBtn} onClick={() => setEditing(true)} aria-label={`Edit ${label}`} title={`Edit this ${unit.toLowerCase()}'s title and description`}>
                    <Pencil className="size-4" aria-hidden />
                  </button>
                  <button
                    type="button"
                    className={cn(iconBtn, "hover:text-error")}
                    disabled={itemCount > 0}
                    onClick={async () => (await ask({ title: `Delete ${label}?`, confirmLabel: "Delete", tone: "danger" })) && undo({ key: `day:${dayId}`, op: { kind: "day", programId, dayId }, message: `${label} deleted.` })}
                    aria-label={`Delete ${label}`}
                    title={itemCount > 0 ? "Move or delete its items first" : `Delete ${label}`}
                  >
                    <Trash2 className="size-4" aria-hidden />
                  </button>
                </span>
              </span>
            )}
          </span>
        )}
      </td>
    </tr>
  );
}

/* ───────────── section header ───────────── */

export function SectionHeaderRow({
  sectionId,
  dayId,
  number,
  title,
  index,
  itemCount,
  locked,
  dayLine,
  hasItems,
  cols,
  links,
}: {
  sectionId: string;
  dayId: string;
  number: number;
  title: string;
  /** position among the unit's sections */
  index: number;
  itemCount: number;
  locked: boolean;
  dayLine: "through" | "end";
  hasItems: boolean;
  cols: number;
  links?: ReactNode;
}) {
  const ask = useConfirm();
  const { programId, drag, run, pending } = useCurriculum();
  const undo = useUndoDelete();
  const gone = useUndoHidden(`section:${sectionId}`);
  const row = useRef<HTMLTableRowElement>(null);
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(title);
  const { over, props } = useDrop(
    (d) => (d.kind === "section" && d.dayId === dayId && d.id !== sectionId) || d.kind === "item",
    (d, after) => {
      if (d.kind === "item") return run(() => placeItem(programId, d.id, dayId, sectionId, 0));
      let at = index + (after ? 1 : 0);
      if (d.index < at) at -= 1;
      if (d.index !== at) run(() => placeSection(programId, d.id, at));
    },
  );
  const gripLeft = 44;
  return (
    <tr ref={row} {...(locked ? {} : props)} className={cn("group border-b border-subtle bg-inset", marker(over), gone && "hidden")}>
      <td colSpan={cols} className="relative py-2 pr-4" style={{ paddingLeft: gripLeft }}>
        <Lines trunks={[{ x: TREE.day, end: dayLine === "end" }]} elbow={{ from: TREE.day, to: gripLeft, y: "50%" }} />
        {hasItems && <span aria-hidden className="pointer-events-none absolute w-px bg-brand-500/35" style={{ left: TREE.section, top: "calc(50% + 14px)", bottom: 0 }} />}
        <span className="flex items-center gap-2">
          {locked ? (
            <span className="relative block size-7 shrink-0" aria-hidden />
          ) : (
            <Grip
              label={`Move section ${title}`}
              onKey={(dir) => run(() => moveSection(programId, sectionId, dir))}
              onStart={(e) => {
                drag.current = { kind: "section", id: sectionId, dayId, index };
                e.dataTransfer.effectAllowed = "move";
                e.dataTransfer.setData("text/plain", title);
                if (row.current) e.dataTransfer.setDragImage(row.current, 24, 18);
              }}
              onEnd={() => (drag.current = null)}
            />
          )}
          <span className="text-caption font-semibold uppercase tracking-wide text-tertiary">Section {number}</span>
          {editing ? (
            <form
              className="flex items-center gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                run(() => renameSection(programId, sectionId, value));
                setEditing(false);
              }}
            >
              <Input value={value} onChange={(e) => setValue(e.target.value)} className="h-8 w-64" aria-label="Section title" autoFocus maxLength={120} />
              <Button type="submit" size="sm" loading={pending}>
                Save
              </Button>
              <Button type="button" size="sm" variant="tertiary" onClick={() => (setEditing(false), setValue(title))}>
                Cancel
              </Button>
            </form>
          ) : (
            <span className="text-body font-semibold text-primary">{title}</span>
          )}
          {!locked && (
            <span className="ml-auto flex items-center gap-4">
              {links}
              <span className={cn(hoverActions, "w-[60px]")}>
                <button type="button" className={iconBtn} onClick={() => setEditing(true)} aria-label={`Rename section ${title}`} title="Rename">
                  <Pencil className="size-4" aria-hidden />
                </button>
                <button
                  type="button"
                  className={cn(iconBtn, "hover:text-error")}
                  onClick={async () =>
                    (await ask({ title: `Remove the section “${title}”?`, message: itemCount ? `Its ${itemCount} item${itemCount === 1 ? "" : "s"} stay in the unit.` : undefined, confirmLabel: "Remove", tone: "danger" })) &&
                    undo({ key: `section:${sectionId}`, op: { kind: "section", programId, sectionId }, message: `Section “${title}” removed.` })
                  }
                  aria-label={`Remove section ${title}`}
                  title="Remove section"
                >
                  <Trash2 className="size-4" aria-hidden />
                </button>
              </span>
            </span>
          )}
        </span>
      </td>
    </tr>
  );
}
