"use client";

import {
  Briefcase,
  Check,
  ClipboardCheck,
  ClipboardList,
  ListChecks,
  FileText,
  MapPin,
  MonitorPlay,
  Play,
  Plus,
  Presentation,
  Trash2,
  Upload,
  Wrench,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Checkbox,
  Field,
  Input,
  Select,
  Textarea,
  Toggle,
} from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { useConfirm } from "@/components/ui/confirm";
import { useUnsavedGuard } from "@/components/ui/use-unsaved-guard";
import { cn } from "@/lib/cn";
import { uploadFile } from "@/lib/upload-client";
import { ACCEPT_ATTR } from "@/lib/uploads";
import { saveItem, type ItemInput } from "@/server/actions/programs";
import { RadioCard } from "./radio-card";
import { DEFAULT_WEIGHTS } from "@/lib/scoring";

type Kind =
  | "video"
  | "pdf"
  | "slides"
  | "reading"
  | "quiz"
  | "assessment"
  | "assignment"
  | "tool"
  | "inperson"
  | "qa"
  | "floor";
export type Question =
  | {
      kind: "mcq";
      text: string;
      options: string[];
      correct: number;
      marks: number;
    }
  | { kind: "short"; text: string; modelAnswer: string; marks: number };
export type EditorValue = Omit<
  ItemInput,
  "programId" | "activityId" | "questions" | "rubric" | "steps"
> & {
  questions: Question[];
  rubric: { label: string; maxPoints: number }[];
  steps: string[];
  fileName?: string | null;
};

const W = DEFAULT_WEIGHTS;
/** What each type is for, shown under the type picker. */
const HINTS: Record<Kind, string> = {
  video: "A YouTube or JW Player video. Done when the trainee watches enough of it.",
  pdf: "A PDF the trainee reads in the LMS.",
  slides: "A slide deck (PDF or PowerPoint) the trainee views in the LMS.",
  reading: "A document the trainee reads in the LMS.",
  quiz: `A short check after a lecture or at the end of a day. Quizzes count ${W.quizzes}% of the overall score; assessments count ${W.assessments}%.`,
  assessment: `A bigger test at the end of a module or the program. Assessments count ${W.assessments}% of the overall score; quizzes count ${W.quizzes}%.`,
  assignment: `Work the trainee submits and a trainer scores against a rubric. Counts ${W.assignments}% of the overall score.`,
  tool: "The trainee tries a tool and confirms they've done it.",
  inperson: "An activity done in person, marked done by the trainee.",
  qa: "A live session at a set time. Attendance is recorded.",
  floor: "An older activity type, kept for items made before it was retired. Works like an in-person activity.",
};

/** Every type an item can be. "floor" is kept for older items but no longer offered in the picker. */
const KINDS: {
  key: Kind;
  label: string;
  icon: ReactNode;
  type: EditorValue["type"];
}[] = [
  {
    key: "video",
    label: "Video",
    icon: <Play className="size-4" />,
    type: "lecture",
  },
  {
    key: "pdf",
    label: "PDF",
    icon: <FileText className="size-4" />,
    type: "reading",
  },
  {
    key: "slides",
    label: "Slides",
    icon: <Presentation className="size-4" />,
    type: "reading",
  },
  {
    key: "reading",
    label: "Reading",
    icon: <MonitorPlay className="size-4" />,
    type: "reading",
  },
  {
    key: "quiz",
    label: "Quiz",
    icon: <ListChecks className="size-4" />,
    type: "assessment",
  },
  {
    key: "assessment",
    label: "Assessment",
    icon: <ClipboardCheck className="size-4" />,
    type: "assessment",
  },
  {
    key: "assignment",
    label: "Assignment",
    icon: <ClipboardList className="size-4" />,
    type: "assignment",
  },
  {
    key: "tool",
    label: "Tool testing",
    icon: <Wrench className="size-4" />,
    type: "activity",
  },
  {
    key: "inperson",
    label: "In-person activity",
    icon: <MapPin className="size-4" />,
    type: "activity",
  },
  {
    key: "qa",
    label: "Q&A session",
    icon: <MapPin className="size-4" />,
    type: "qa",
  },
  {
    key: "floor",
    label: "Floor readiness",
    icon: <Briefcase className="size-4" />,
    type: "floor",
  },
];

export function kindOf(
  v: Pick<EditorValue, "type" | "format" | "assessmentKind" | "toolUrl">,
): Kind {
  switch (v.type) {
    case "lecture":
      return "video";
    case "reading":
      return v.format === "slides"
        ? "slides"
        : v.format === "reading"
          ? "reading"
          : "pdf";
    case "assessment":
      return v.assessmentKind === "assessment" ? "assessment" : "quiz";
    case "activity":
      return v.toolUrl ? "tool" : "inperson";
    default:
      return v.type as Kind;
  }
}

const DUE = [
  { v: 0, label: "No due time" },
  { v: 4, label: "4 hours after it opens" },
  { v: 9, label: "9 hours after (same evening)" },
  { v: 24, label: "1 day after" },
  { v: 48, label: "2 days after" },
  { v: 72, label: "3 days after" },
];

function SwitchRow({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="flex items-start justify-between gap-4">
      <span>
        <span className="block text-body font-semibold text-primary">
          {label}
        </span>
        {description && (
          <span className="block text-caption text-tertiary">
            {description}
          </span>
        )}
      </span>
      <Toggle label={label} checked={checked} onChange={onChange} />
    </div>
  );
}

function Section({
  title,
  children,
  action,
}: {
  title: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <Card title={title} action={action}>
      <div className="flex flex-col gap-4">{children}</div>
    </Card>
  );
}

function Lines({
  label,
  value,
  onChange,
  placeholder,
  max = 20,
}: {
  label: string;
  value: string[];
  onChange: (v: string[]) => void;
  placeholder: string;
  max?: number;
}) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1.5 text-body font-medium text-body">
        {label}
      </legend>
      {value.map((s, i) => (
        <div key={i} className="flex items-center gap-2">
          <span className="w-5 text-caption font-semibold text-tertiary">
            {i + 1}.
          </span>
          <Input
            value={s}
            onChange={(e) =>
              onChange(value.map((x, j) => (j === i ? e.target.value : x)))
            }
            aria-label={`${label} ${i + 1}`}
            maxLength={500}
          />
          <button
            type="button"
            onClick={() => onChange(value.filter((_, j) => j !== i))}
            className="rounded-md p-1.5 text-tertiary hover:bg-inset hover:text-error"
            aria-label={`Remove ${label.toLowerCase()} ${i + 1}`}
          >
            <Trash2 className="size-4" aria-hidden />
          </button>
        </div>
      ))}
      {value.length < max && (
        <button
          type="button"
          onClick={() => onChange([...value, ""])}
          className="inline-flex w-fit items-center gap-1.5 text-body font-semibold text-brand-600 hover:underline"
        >
          <Plus className="size-4" aria-hidden />{" "}
          {value.length ? "Add another" : placeholder}
        </button>
      )}
    </fieldset>
  );
}

export function ItemEditor({
  programId,
  activityId,
  days,
  initial,
  passMark,
  unit,
  blobEnabled,
  header,
}: {
  programId: string;
  activityId: string | null;
  days: { id: string; label: string; sections?: { id: string; title: string }[] }[];
  initial: EditorValue;
  passMark: number | null;
  /** "Day", "Module"… */
  unit: string;
  blobEnabled: boolean;
  header: (actions: ReactNode) => ReactNode;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const ask = useConfirm();
  const [v, setV] = useState<EditorValue>(initial);
  // what "no changes yet" looks like; picking a type on a new item moves it, since nothing is typed yet
  const [clean, setClean] = useState(() => JSON.stringify(initial));
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [pending, start] = useTransition();
  const set = <K extends keyof EditorValue>(k: K, val: EditorValue[K]) =>
    setV((x) => ({ ...x, [k]: val }));
  const kind = kindOf(v);
  const editing = !!activityId;
  const dirty = JSON.stringify(v) !== clean;
  useUnsavedGuard(dirty && !pending);

  const pick = (k: Kind) => {
    const def = KINDS.find((x) => x.key === k)!;
    const next: EditorValue = {
      ...v,
      type: def.type,
      format:
        k === "slides"
          ? "slides"
          : k === "reading"
            ? "reading"
            : k === "pdf"
              ? "pdf"
              : v.format,
      assessmentKind:
        k === "assessment"
          ? "assessment"
          : k === "quiz"
            ? "quiz"
            : v.assessmentKind,
      toolUrl:
        k === "tool"
          ? (v.toolUrl ?? "https://")
          : k === "inperson"
            ? ""
            : v.toolUrl,
      required: def.type === "lecture" ? v.required : false,
    };
    setV(next);
    if (!dirty) setClean(JSON.stringify(next));
  };

  const save = () =>
    start(async () => {
      setError(null);
      const { fileName, ...rest } = v;
      void fileName;
      const isQuiz = rest.type === "assessment";
      const hasSteps =
        rest.type === "assignment" ||
        rest.type === "activity" ||
        rest.type === "floor";
      const res = await saveItem({
        ...rest,
        programId,
        activityId,
        toolUrl: kind === "tool" ? v.toolUrl : "",
        questions: isQuiz ? rest.questions : undefined,
        rubric: rest.type === "assignment" ? rest.rubric : undefined,
        steps: hasSteps ? rest.steps.filter((x) => x.trim()) : undefined,
      });
      if (!res.ok) {
        setError(res.error);
        window.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }
      toast({
        tone: "success",
        message: editing ? "Saved to the draft." : "Item added to the draft.",
      });
      router.push(res.href);
    });

  const totalMarks = v.questions.reduce((n, q) => n + q.marks, 0);
  const rubricTotal = v.rubric.reduce((n, r) => n + r.maxPoints, 0);
  const setQ = (i: number, q: Question) =>
    set(
      "questions",
      v.questions.map((x, j) => (j === i ? q : x)),
    );

  const actions = (
    <>
      <Button
        variant="secondary"
        onClick={async () =>
          (!dirty ||
            (await ask({ title: "Discard your changes?", message: "What you've filled in so far is lost.", confirmLabel: "Discard", tone: "danger" }))) &&
          router.push(`/train/programs/${programId}`)
        }
      >
        Cancel
      </Button>
      <Button onClick={save} loading={pending} disabled={uploading}>
        {editing
          ? "Save"
          : `Add to ${days.find((d) => d.id === v.dayId)?.label.split(" · ")[0] ?? unit.toLowerCase()}`}
      </Button>
    </>
  );

  return (
    <>
      {header(actions)}
      {error && (
        <p
          role="alert"
          className="rounded-md border border-[#fda29b] bg-[#fef3f2] px-4 py-3 text-body font-medium text-error"
        >
          {error}
        </p>
      )}
      <div className="grid gap-[26px] lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex min-w-0 flex-col gap-[26px]">
          {!editing && (
            <Section title="Activity type">
              <div
                className="flex flex-wrap gap-2.5"
                role="radiogroup"
                aria-label="Activity type"
              >
                {KINDS.filter((k) => k.key !== "floor").map((k) => (
                  <button
                    key={k.key}
                    type="button"
                    role="radio"
                    aria-checked={kind === k.key}
                    onClick={() => pick(k.key)}
                    className={cn(
                      "inline-flex items-center gap-2 rounded-md border px-3.5 py-2 text-body font-semibold",
                      kind === k.key
                        ? "border-brand-500 bg-brand-25 text-brand-600"
                        : "border-input text-strong hover:bg-inset",
                    )}
                  >
                    {k.icon}
                    {k.label}
                  </button>
                ))}
              </div>
              <p className="mt-3 text-caption text-tertiary" aria-live="polite">
                {HINTS[kind]}
              </p>
            </Section>
          )}

          <Section title={KINDS.find((k) => k.key === kind)!.label}>
            <Field label="Title">
              {(f) => (
                <Input
                  {...f}
                  value={v.title}
                  onChange={(e) => set("title", e.target.value)}
                  maxLength={160}
                  placeholder="e.g. Logging a discovery call in the CRM"
                />
              )}
            </Field>

            {kind === "video" && (
              <>
                <div
                  className="grid gap-3 sm:grid-cols-2"
                  role="radiogroup"
                  aria-label="Video source"
                >
                  {(
                    [
                      ["youtube", "YouTube link"],
                      ["jwplayer", "JW Player"],
                    ] as const
                  ).map(([key, label]) => (
                    <label
                      key={key}
                      className={cn(
                        "flex cursor-pointer items-center gap-3 rounded-md border px-4 py-2.5 text-body font-medium",
                        v.source === key
                          ? "border-brand-500 bg-brand-25"
                          : "border-input",
                      )}
                    >
                      <input
                        type="radio"
                        name="source"
                        checked={v.source === key}
                        onChange={() => set("source", key)}
                        className="size-4 accent-[var(--brand-600)]"
                      />
                      {label}
                    </label>
                  ))}
                </div>
                <Field
                  label={
                    v.source === "jwplayer"
                      ? "JW Player media ID"
                      : "YouTube URL"
                  }
                  hint={
                    v.source === "jwplayer"
                      ? "The 8-character ID from the JW Player dashboard."
                      : "Unlisted videos work. Paste the share link."
                  }
                >
                  {(f) => (
                    <Input
                      {...f}
                      value={v.videoRef ?? ""}
                      onChange={(e) => set("videoRef", e.target.value)}
                      placeholder={
                        v.source === "jwplayer"
                          ? "aB3k9TzQ"
                          : "https://youtu.be/…"
                      }
                    />
                  )}
                </Field>
                <Field
                  label="Length (minutes)"
                  hint="Shown to trainees before they start."
                >
                  {(f) => (
                    <Input
                      {...f}
                      type="number"
                      min={0}
                      max={600}
                      value={v.minutes ?? ""}
                      onChange={(e) =>
                        set(
                          "minutes",
                          e.target.value ? Number(e.target.value) : undefined,
                        )
                      }
                      className="w-32"
                    />
                  )}
                </Field>
              </>
            )}

            {(kind === "pdf" || kind === "slides" || kind === "reading") && (
              <>
                <Field
                  label="File"
                  hint={
                    kind === "slides"
                      ? "Export slides as PDF so they open in the viewer."
                      : kind === "reading"
                        ? "PDF, PNG or JPG, up to 25 MB."
                        : "PDF, up to 25 MB."
                  }
                >
                  {(f) => (
                    <div className="flex flex-wrap items-center gap-3">
                      <label
                        className={cn(
                          "inline-flex cursor-pointer items-center gap-2 rounded-md border border-input px-4 py-2 text-body font-semibold text-strong hover:bg-inset",
                          uploading && "opacity-50",
                        )}
                      >
                        <Upload className="size-4" aria-hidden />
                        {uploading
                          ? "Uploading…"
                          : v.fileUrl
                            ? "Replace file"
                            : "Upload file"}
                        <input
                          id={f.id}
                          type="file"
                          accept={ACCEPT_ATTR}
                          className="sr-only"
                          disabled={uploading}
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            e.target.value = "";
                            if (!file) return;
                            setUploading(true);
                            try {
                              const up = await uploadFile(file, "content", {
                                blobEnabled,
                              });
                              setV((x) => ({
                                ...x,
                                fileUrl: up.url,
                                fileName: up.name,
                              }));
                            } catch (err) {
                              toast({
                                tone: "error",
                                message: (err as Error).message,
                              });
                            } finally {
                              setUploading(false);
                            }
                          }}
                        />
                      </label>
                      {v.fileUrl && (
                        <a
                          href={v.fileUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-body font-medium text-brand-600 hover:underline"
                        >
                          {v.fileName ?? "Current file"}
                        </a>
                      )}
                    </div>
                  )}
                </Field>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Pages">
                    {(f) => (
                      <Input
                        {...f}
                        type="number"
                        min={0}
                        value={v.pages ?? ""}
                        onChange={(e) =>
                          set(
                            "pages",
                            e.target.value ? Number(e.target.value) : undefined,
                          )
                        }
                      />
                    )}
                  </Field>
                  <Field label="Reading time (minutes)">
                    {(f) => (
                      <Input
                        {...f}
                        type="number"
                        min={0}
                        value={v.minutes ?? ""}
                        onChange={(e) =>
                          set(
                            "minutes",
                            e.target.value ? Number(e.target.value) : undefined,
                          )
                        }
                      />
                    )}
                  </Field>
                </div>
              </>
            )}

            {kind === "qa" && (
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label="Starts (IST)" className="sm:col-span-1">
                  {(f) => (
                    <Input
                      {...f}
                      type="datetime-local"
                      value={v.startsAt ?? ""}
                      onChange={(e) => set("startsAt", e.target.value)}
                    />
                  )}
                </Field>
                <Field label="Length (minutes)">
                  {(f) => (
                    <Input
                      {...f}
                      type="number"
                      min={5}
                      value={v.durationMinutes ?? 60}
                      onChange={(e) =>
                        set("durationMinutes", Number(e.target.value))
                      }
                    />
                  )}
                </Field>
                <Field label="Room">
                  {(f) => (
                    <Input
                      {...f}
                      value={v.room ?? ""}
                      onChange={(e) => set("room", e.target.value)}
                      placeholder="e.g. Training room 2"
                    />
                  )}
                </Field>
              </div>
            )}

            {kind === "tool" && (
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Tool link">
                  {(f) => (
                    <Input
                      {...f}
                      value={v.toolUrl ?? ""}
                      onChange={(e) => set("toolUrl", e.target.value)}
                      placeholder="https://"
                    />
                  )}
                </Field>
                <Field label="Tool name">
                  {(f) => (
                    <Input
                      {...f}
                      value={v.toolName ?? ""}
                      onChange={(e) => set("toolName", e.target.value)}
                      placeholder="e.g. CRM sandbox"
                    />
                  )}
                </Field>
              </div>
            )}

            {(kind === "tool" ||
              kind === "inperson" ||
              kind === "floor" ||
              kind === "assignment") && (
              <Lines
                label="Steps"
                value={v.steps}
                onChange={(s) => set("steps", s)}
                placeholder="Add a step"
              />
            )}
            {(kind === "tool" || kind === "inperson" || kind === "floor") && (
              <Field
                label="Confirmation button"
                hint="What the trainee ticks when they're done."
              >
                {(f) => (
                  <Input
                    {...f}
                    value={v.confirmLabel ?? ""}
                    onChange={(e) => set("confirmLabel", e.target.value)}
                    placeholder="I've completed this activity"
                  />
                )}
              </Field>
            )}

            <Field
              label="Google Drive link (optional)"
              hint={
                kind === "pdf" || kind === "slides" || kind === "reading"
                  ? "Use it instead of uploading a file, or as extra material. Share it with “Anyone at Novatr with the link” so trainees can open it."
                  : "A Drive file, folder, Doc, Sheet or Slides deck trainees see with this item. Share it with “Anyone at Novatr with the link”."
              }
            >
              {(f) => (
                <Input
                  {...f}
                  type="url"
                  value={v.driveUrl ?? ""}
                  onChange={(e) => set("driveUrl", e.target.value)}
                  placeholder="https://drive.google.com/…"
                  maxLength={1000}
                />
              )}
            </Field>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Key coverage (optional)">
                {(f) => (
                  <Textarea
                    {...f}
                    rows={2}
                    value={v.coverage}
                    onChange={(e) => set("coverage", e.target.value)}
                    placeholder="e.g. Call notes, next step, deal stage"
                    maxLength={1000}
                  />
                )}
              </Field>
              <Field label="Outcome (optional)">
                {(f) => (
                  <Textarea
                    {...f}
                    rows={2}
                    value={v.outcome}
                    onChange={(e) => set("outcome", e.target.value)}
                    placeholder="e.g. Logs every call the same day"
                    maxLength={1000}
                  />
                )}
              </Field>
            </div>
          </Section>

          {kind === "assignment" && (
            <Section
              title="Rubric"
              action={
                <span className="text-body font-semibold text-secondary">
                  Out of {rubricTotal}
                </span>
              }
            >
              {v.rubric.map((r, i) => (
                <div key={i} className="flex items-center gap-2">
                  <Input
                    value={r.label}
                    onChange={(e) =>
                      set(
                        "rubric",
                        v.rubric.map((x, j) =>
                          j === i ? { ...x, label: e.target.value } : x,
                        ),
                      )
                    }
                    placeholder="e.g. Covered BIM and non-BIM tools"
                    aria-label={`Rubric line ${i + 1}`}
                  />
                  <Input
                    type="number"
                    min={1}
                    max={100}
                    value={r.maxPoints}
                    onChange={(e) =>
                      set(
                        "rubric",
                        v.rubric.map((x, j) =>
                          j === i
                            ? { ...x, maxPoints: Number(e.target.value) || 1 }
                            : x,
                        ),
                      )
                    }
                    className="w-24"
                    aria-label={`Points for line ${i + 1}`}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const gone = v.rubric[i]!;
                      setV((x) => ({ ...x, rubric: x.rubric.filter((_, j) => j !== i) }));
                      toast({ tone: "success", message: `Rubric line ${i + 1} removed.`, action: { label: "Undo", onClick: () => setV((x) => ({ ...x, rubric: [...x.rubric.slice(0, i), gone, ...x.rubric.slice(i)] })) } });
                    }}
                    className="rounded-md p-1.5 text-tertiary hover:bg-inset hover:text-error"
                    aria-label={`Remove rubric line ${i + 1}`}
                  >
                    <Trash2 className="size-4" aria-hidden />
                  </button>
                </div>
              ))}
              <button
                type="button"
                onClick={() =>
                  set("rubric", [...v.rubric, { label: "", maxPoints: 2 }])
                }
                className="inline-flex w-fit items-center gap-1.5 text-body font-semibold text-brand-600 hover:underline"
              >
                <Plus className="size-4" aria-hidden /> Add rubric line
              </button>
              <Checkbox
                label="Trainers can ask for a resubmission"
                checked={!!v.allowResubmission}
                onChange={(e) => set("allowResubmission", e.target.checked)}
              />
            </Section>
          )}

          {(kind === "quiz" || kind === "assessment") && (
            <>
              {v.questions.map((q, i) => (
                <section
                  key={i}
                  aria-label={`Question ${i + 1}`}
                  className="rounded-xl border border-subtle bg-surface p-6"
                >
                  <div className="flex items-start gap-3">
                    <span className="mt-2 rounded-md bg-brand-50 px-2 py-0.5 text-caption font-semibold text-brand-600">
                      Q{i + 1}
                    </span>
                    <Textarea
                      rows={1}
                      value={q.text}
                      onChange={(e) => setQ(i, { ...q, text: e.target.value })}
                      placeholder="Question"
                      aria-label={`Question ${i + 1} text`}
                      className="min-h-10 min-w-0 flex-1"
                      maxLength={1000}
                    />
                    <div className="w-44 shrink-0">
                      <Select
                        value={q.kind}
                        onChange={(e) =>
                          setQ(
                            i,
                            e.target.value === "mcq"
                              ? {
                                  kind: "mcq",
                                  text: q.text,
                                  options: ["", ""],
                                  correct: 0,
                                  marks: q.marks,
                                }
                              : {
                                  kind: "short",
                                  text: q.text,
                                  modelAnswer: "",
                                  marks: q.marks,
                                },
                          )
                        }
                        aria-label={`Question ${i + 1} type`}
                      >
                        <option value="mcq">Multiple choice</option>
                        <option value="short">Short answer</option>
                      </Select>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const gone = v.questions[i]!;
                        setV((x) => ({ ...x, questions: x.questions.filter((_, j) => j !== i) }));
                        toast({ tone: "success", message: `Question ${i + 1} deleted.`, action: { label: "Undo", onClick: () => setV((x) => ({ ...x, questions: [...x.questions.slice(0, i), gone, ...x.questions.slice(i)] })) } });
                      }}
                      className="mt-1.5 rounded-md p-1.5 text-tertiary hover:bg-inset hover:text-error"
                      aria-label={`Delete question ${i + 1}`}
                    >
                      <Trash2 className="size-4" aria-hidden />
                    </button>
                  </div>
                  {q.kind === "mcq" ? (
                    <div
                      className="mt-4 flex flex-col gap-2.5"
                      role="radiogroup"
                      aria-label={`Correct answer for question ${i + 1}`}
                    >
                      {q.options.map((o, oi) => (
                        <div
                          key={oi}
                          className={cn(
                            "flex items-center gap-3 rounded-md border px-3 py-1.5",
                            q.correct === oi
                              ? "border-[#75e0a7] bg-[#f6fef9]"
                              : "border-subtle",
                          )}
                        >
                          <input
                            type="radio"
                            name={`q${i}`}
                            checked={q.correct === oi}
                            onChange={() => setQ(i, { ...q, correct: oi })}
                            className="size-4 accent-[var(--brand-600)]"
                            aria-label={`Option ${oi + 1} is correct`}
                          />
                          <input
                            value={o}
                            onChange={(e) =>
                              setQ(i, {
                                ...q,
                                options: q.options.map((x, j) =>
                                  j === oi ? e.target.value : x,
                                ),
                              })
                            }
                            placeholder={`Option ${oi + 1}`}
                            className="h-8 flex-1 bg-transparent text-body outline-none"
                            aria-label={`Question ${i + 1} option ${oi + 1}`}
                            maxLength={300}
                          />
                          {q.correct === oi && (
                            <span className="inline-flex items-center gap-1 text-caption font-semibold text-success">
                              <Check className="size-3.5" aria-hidden /> Correct
                            </span>
                          )}
                          {q.options.length > 2 && (
                            <button
                              type="button"
                              onClick={() =>
                                setQ(i, {
                                  ...q,
                                  options: q.options.filter((_, j) => j !== oi),
                                  correct:
                                    q.correct === oi
                                      ? 0
                                      : q.correct > oi
                                        ? q.correct - 1
                                        : q.correct,
                                })
                              }
                              className="rounded-md p-1 text-tertiary hover:text-error"
                              aria-label={`Remove option ${oi + 1}`}
                            >
                              <Trash2 className="size-3.5" aria-hidden />
                            </button>
                          )}
                        </div>
                      ))}
                      {q.options.length < 8 && (
                        <button
                          type="button"
                          onClick={() =>
                            setQ(i, { ...q, options: [...q.options, ""] })
                          }
                          className="inline-flex w-fit items-center gap-1.5 text-body font-semibold text-brand-600 hover:underline"
                        >
                          <Plus className="size-4" aria-hidden /> Add option
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="mt-4">
                      <Field
                        label="Model answer (only trainers see this)"
                        hint="Short answers go to the trainer's review queue for marking."
                      >
                        {(f) => (
                          <Textarea
                            {...f}
                            rows={2}
                            value={q.modelAnswer}
                            onChange={(e) =>
                              setQ(i, { ...q, modelAnswer: e.target.value })
                            }
                            maxLength={2000}
                          />
                        )}
                      </Field>
                    </div>
                  )}
                  <label className="mt-4 flex items-center gap-2 text-body text-secondary">
                    Marks
                    <Input
                      type="number"
                      min={1}
                      max={20}
                      value={q.marks}
                      onChange={(e) =>
                        setQ(i, { ...q, marks: Number(e.target.value) || 1 })
                      }
                      className="h-8 w-20"
                    />
                  </label>
                </section>
              ))}
              <button
                type="button"
                onClick={() =>
                  set("questions", [
                    ...v.questions,
                    {
                      kind: "mcq",
                      text: "",
                      options: ["", "", "", ""],
                      correct: 0,
                      marks: 1,
                    },
                  ])
                }
                className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-brand-500/50 py-4 text-body font-semibold text-brand-600 hover:bg-brand-25"
              >
                <Plus className="size-4" aria-hidden /> Add question
              </button>
            </>
          )}
        </div>

        <div className="flex min-w-0 flex-col gap-[26px]">
          <Section title="Settings">
            <Field label={unit}>
              {(f) => (
                <Select
                  {...f}
                  value={v.dayId}
                  onChange={(e) => (set("dayId", e.target.value), set("sectionId", null))}
                >
                  {days.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.label}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            {(days.find((d) => d.id === v.dayId)?.sections?.length ?? 0) > 0 && (
              <Field label="Section" hint="Optional. Leave it out to keep the item straight in the unit.">
                {(f) => (
                  <Select {...f} value={v.sectionId ?? ""} onChange={(e) => set("sectionId", e.target.value || null)}>
                    <option value="">No section</option>
                    {days
                      .find((d) => d.id === v.dayId)!
                      .sections!.map((x) => (
                        <option key={x.id} value={x.id}>
                          {x.title}
                        </option>
                      ))}
                  </Select>
                )}
              </Field>
            )}
            {kind === "video" && (
              <>
                <SwitchRow
                  label="Required"
                  description={`Must be finished to open the next ${unit.toLowerCase()}. Turn it off for an optional video, which won't count towards progress.`}
                  checked={v.required}
                  onChange={(on) => set("required", on)}
                />
                <Field label="Counts as watched at" hint="The video is marked complete once the trainee has watched this much of it. Skipping ahead doesn't count.">
                  {(f) => (
                    <Select
                      {...f}
                      value={v.completionPercent ?? 90}
                      onChange={(e) =>
                        set("completionPercent", Number(e.target.value))
                      }
                    >
                      {[50, 75, 80, 90, 95, 100].map((p) => (
                        <option key={p} value={p}>
                          {p}% watched
                        </option>
                      ))}
                    </Select>
                  )}
                </Field>
                <SwitchRow
                  label="Let trainees mark it complete"
                  description="For videos they've seen elsewhere."
                  checked={!!v.allowMarkComplete}
                  onChange={(on) => set("allowMarkComplete", on)}
                />
              </>
            )}
            {(kind === "assignment" ||
              kind === "quiz" ||
              kind === "assessment" ||
              kind === "tool" ||
              kind === "inperson" ||
              kind === "floor") && (
              <Field label="Due">
                {(f) => (
                  <Select
                    {...f}
                    value={v.dueHours ?? 0}
                    onChange={(e) =>
                      set("dueHours", Number(e.target.value) || null)
                    }
                  >
                    {DUE.map((o) => (
                      <option key={o.v} value={o.v}>
                        {o.label}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
            )}
            <SwitchRow
              label="Allow ratings"
              description="Anonymous to trainers."
              checked={v.allowRatings}
              onChange={(on) => set("allowRatings", on)}
            />
          </Section>

          {(kind === "quiz" || kind === "assessment") && (
            <>
              <Section title="Assessment settings">
                <Field label="Time limit">
                  {(f) => (
                    <Select
                      {...f}
                      value={v.timeLimitMinutes ?? 0}
                      onChange={(e) =>
                        set("timeLimitMinutes", Number(e.target.value))
                      }
                    >
                      {[0, 5, 10, 15, 20, 30, 45, 60, 90].map((m) => (
                        <option key={m} value={m}>
                          {m ? `${m} min` : "No limit"}
                        </option>
                      ))}
                    </Select>
                  )}
                </Field>
                <Field label="Attempts">
                  {(f) => (
                    <Select
                      {...f}
                      value={v.attempts ?? 1}
                      onChange={(e) => set("attempts", Number(e.target.value))}
                    >
                      {[1, 2, 3, 5].map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </Select>
                  )}
                </Field>
                <p className="text-caption text-tertiary">
                  {passMark == null ? "No pass mark for this program." : `Pass mark: ${passMark}% (set for the whole program).`}{" "}
                  {v.assessmentKind === "assessment" ? `Assessments count ${W.assessments}% of the overall score; quizzes ${W.quizzes}%.` : `Quizzes count ${W.quizzes}% of the overall score; assessments ${W.assessments}%.`}
                </p>
                <SwitchRow
                  label="Shuffle questions"
                  checked={!!v.shuffle}
                  onChange={(on) => set("shuffle", on)}
                />
                <SwitchRow
                  label="Show answers after submit"
                  description="The right answers appear once a trainee passes or has no attempts left."
                  checked={!!v.showAnswers}
                  onChange={(on) => set("showAnswers", on)}
                />
                <fieldset className="flex flex-col gap-2">
                  <legend className="mb-2 text-body font-medium text-primary">How it opens</legend>
                  {(
                    [
                      ["auto", "By itself", "Opens on its own when the trainee reaches it."],
                      ["batch", "When it's opened for the batch", "Stays locked until a trainer or admin opens it for the whole batch."],
                      ["trainee", "When each trainee is approved", "Trainees ask to start, and a trainer or admin approves each one."],
                    ] as const
                  ).map(([val, title, body]) => (
                    <RadioCard key={val} name="openBy" checked={(v.openBy ?? "auto") === val} onChange={() => set("openBy", val)} title={title} body={body} />
                  ))}
                </fieldset>
                <SwitchRow
                  label={`Open after the ${unit.toLowerCase()}'s videos`}
                  description={`Locked until the trainee finishes the ${unit.toLowerCase()}'s lectures.`}
                  checked={!!v.lockUntilLecturesDone}
                  onChange={(on) => set("lockUntilLecturesDone", on)}
                />
              </Section>
              <Section title="Summary">
                <dl className="flex flex-col gap-2.5 text-body">
                  {[
                    [
                      "Multiple choice",
                      v.questions.filter((q) => q.kind === "mcq").length,
                    ],
                    [
                      "Short answer",
                      v.questions.filter((q) => q.kind === "short").length,
                    ],
                    ["Total marks", totalMarks],
                  ].map(([k, n]) => (
                    <div key={k} className="flex justify-between">
                      <dt className="text-tertiary">{k}</dt>
                      <dd className="font-semibold text-primary">{n}</dd>
                    </div>
                  ))}
                </dl>
              </Section>
            </>
          )}
        </div>
      </div>
    </>
  );
}
