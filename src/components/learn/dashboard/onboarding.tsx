"use client";

import { useEffect, useLayoutEffect, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { ArrowRight, CalendarCheck, MessageSquare, ClipboardCheck } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { useMounted } from "@/components/ui/use-mounted";
import { markTourDone, markWelcomeSeen } from "@/server/actions/shell";

/** Welcome (first sign-in, once per user). */
/** How the program opens, from openingPoint() in src/lib/units.ts. */
type Pace = { title: string; body: string };

export function WelcomeModal({ firstName, programName, pace, onDone }: { firstName: string; programName: string; pace: Pace; onDone: (tour: boolean) => void }) {
  const [open, setOpen] = useState(true);
  const [pending, start] = useTransition();
  const finish = (tour: boolean) =>
    start(async () => {
      await markWelcomeSeen(tour);
      setOpen(false);
      onDone(tour);
    });
  const points = [
    { icon: CalendarCheck, title: pace.title, body: pace.body },
    { icon: ClipboardCheck, title: "Your trainer reviews your work", body: "Assignments are scored against a rubric. You'll see the feedback right here." },
    { icon: MessageSquare, title: "Stuck? Raise a query", body: "Ask from any video or from Queries. Your trainer usually replies within a working day." },
  ];
  return (
    <Modal
      open={open}
      onClose={() => finish(false)}
      title={`Welcome, ${firstName}!`}
      description={`You're enrolled in ${programName}. Here's how it works.`}
      size="md"
      footer={
        <>
          <Button variant="secondary" onClick={() => finish(false)} disabled={pending}>
            Skip for now
          </Button>
          <Button onClick={() => finish(true)} loading={pending} iconRight={<ArrowRight className="size-4" aria-hidden />} data-autofocus>
            Take the quick tour
          </Button>
        </>
      }
    >
      <ul className="flex flex-col gap-4">
        {points.map((p) => (
          <li key={p.title} className="flex gap-4">
            <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
              <p.icon className="size-5" aria-hidden />
            </span>
            <span>
              <span className="block text-body-strong font-semibold text-primary">{p.title}</span>
              <span className="block text-body text-secondary">{p.body}</span>
            </span>
          </li>
        ))}
      </ul>
    </Modal>
  );
}

export type TourStep = { target: string; title: string; body: string };

const TRAINEE_STEPS: TourStep[] = [
  { target: "continue", title: "Pick up where you left off", body: "Your next video and today's tasks always sit here, so you never lose your place in the program." },
  { target: "nav-studio", title: "Everything in one studio", body: "Open the Training Studio to see your whole program. Hover any part of it to preview its schedule." },
  { target: "score", title: "Track how you're doing", body: "Your overall score updates as quizzes and assignments are marked. Open Report for the details." },
];

/**
 * Coach marks (Handoff §4.2, §8): highlight cut-out (radius 20), pulsing beacon (halo 36, dot 22),
 * 312 px card with step count, Skip tour and Next. Stored per user so it never repeats.
 */
export function CoachMarks({ onDone, steps: STEPS = TRAINEE_STEPS }: { onDone?: () => void; steps?: TourStep[] }) {
  const mounted = useMounted();
  const [step, setStep] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const [done, setDone] = useState(false);
  const s = STEPS[step]!;

  useLayoutEffect(() => {
    const find = () => {
      const el = [...document.querySelectorAll<HTMLElement>(`[data-tour="${s.target}"]`)].find((e) => e.offsetParent !== null);
      if (!el) return setRect(null);
      el.scrollIntoView({ block: "center", behavior: "instant" as ScrollBehavior });
      setRect(el.getBoundingClientRect());
    };
    find();
    window.addEventListener("resize", find);
    window.addEventListener("scroll", find, true);
    return () => {
      window.removeEventListener("resize", find);
      window.removeEventListener("scroll", find, true);
    };
  }, [s.target]);

  const finish = () => {
    setDone(true);
    void markTourDone();
    onDone?.();
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && finish();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });

  if (done || !mounted) return null;
  const pad = 6;
  const r = rect ? { x: rect.left - pad, y: rect.top - pad, w: rect.width + pad * 2, h: rect.height + pad * 2 } : null;
  const cardW = 312;
  const vw = typeof window !== "undefined" ? window.innerWidth : 1440;
  const vh = typeof window !== "undefined" ? window.innerHeight : 900;
  const below = r ? r.y + r.h + 220 < vh : true;
  const cardLeft = r ? Math.min(Math.max(16, r.x + 24), vw - cardW - 16) : vw / 2 - cardW / 2;
  const cardTop = r ? (below ? r.y + r.h + 16 : Math.max(16, r.y - 200)) : vh / 2 - 100;

  return createPortal(
    <div className="fixed inset-0 z-[55]" role="dialog" aria-modal="true" aria-labelledby="tour-title">
      <svg className="absolute inset-0 size-full" aria-hidden>
        <defs>
          <mask id="tour-mask">
            <rect width="100%" height="100%" fill="white" />
            {r && <rect x={r.x} y={r.y} width={r.w} height={r.h} rx={20} fill="black" />}
          </mask>
        </defs>
        <rect width="100%" height="100%" fill="rgba(16,24,40,0.5)" mask="url(#tour-mask)" />
        {r && <rect x={r.x} y={r.y} width={r.w} height={r.h} rx={20} fill="none" stroke="var(--brand-500)" strokeWidth={2} strokeDasharray="6 4" />}
      </svg>
      {r && (
        <span className="absolute flex size-9 items-center justify-center" style={{ left: r.x + r.w - 18, top: r.y - 18 }} aria-hidden>
          <span className="absolute size-9 rounded-full bg-brand-500/40 animate-pulse-ring" />
          <span className="relative flex size-[22px] items-center justify-center rounded-full bg-brand-600 text-micro font-bold text-white">{step + 1}</span>
        </span>
      )}
      <div className="absolute w-[312px] rounded-[14px] bg-surface p-4 shadow-lg animate-rise" style={{ left: cardLeft, top: cardTop }}>
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-2 py-0.5 text-micro font-semibold text-brand-600">
            <span className="size-1.5 rounded-full bg-brand-600" aria-hidden /> Quick tour
          </span>
          <span className="text-caption text-muted">
            {step + 1} of {STEPS.length}
          </span>
        </div>
        <h2 id="tour-title" className="mt-3 text-title-sm font-bold text-primary">
          {s.title}
        </h2>
        <p className="mt-2 text-body text-secondary">{s.body}</p>
        <div className="mt-4 flex items-center gap-3">
          <span className="flex flex-1 gap-1" aria-hidden>
            {STEPS.map((_, i) => (
              <span key={i} className={i === step ? "h-1.5 w-4 rounded-full bg-brand-600" : "size-1.5 rounded-full bg-divider"} />
            ))}
          </span>
          <button type="button" onClick={finish} className="text-body font-medium text-secondary hover:text-strong">
            Skip tour
          </button>
          <Button size="sm" className="bg-[#101828]" onClick={() => (step < STEPS.length - 1 ? setStep(step + 1) : finish())} iconRight={<ArrowRight className="size-3.5" aria-hidden />} autoFocus>
            {step < STEPS.length - 1 ? "Next" : "Done"}
          </Button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** Orchestrates first run: Welcome once, then the tour if chosen or not yet done. */
export function FirstRun({ showWelcome, showTour, firstName, programName, pace }: { showWelcome: boolean; showTour: boolean; firstName: string; programName: string; pace: Pace }) {
  const [phase, setPhase] = useState<"welcome" | "tour" | "none">(showWelcome ? "welcome" : showTour ? "tour" : "none");
  if (phase === "welcome") return <WelcomeModal firstName={firstName} programName={programName} pace={pace} onDone={(tour) => setPhase(tour ? "tour" : "none")} />;
  if (phase === "tour") return <CoachMarks onDone={() => setPhase("none")} />;
  return null;
}
