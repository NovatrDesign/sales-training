"use client";

import { usePathname, useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { BookOpen, ChevronRight, CirclePlay, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { GUIDES, guideFiles, type GuideRole } from "@/lib/guide";
import { markWelcomeSeen } from "@/server/actions/shell";
import { GuideVideo } from "./guide-video";

/**
 * First sign-in, every role, once: watch the video, read the steps, or skip. It lives in the shell
 * rather than the dashboard, and only reads `show` once, so saving the choice (which refreshes the
 * page) can't close the video as it starts.
 */
export function WelcomeGuide({ role, show, firstName, note, canTour }: { role: GuideRole; show: boolean; firstName: string; note?: string; canTour: boolean }) {
  const g = GUIDES[role];
  const onDashboard = usePathname() === g.home;
  const router = useRouter();
  const { toast } = useToast();
  const [view, setView] = useState<"choose" | "video" | "closed">(show ? "choose" : "closed");
  const [pending, start] = useTransition();

  const choose = (next: "video" | "read" | "tour" | "skip") =>
    start(async () => {
      try {
        await markWelcomeSeen(next === "tour");
      } catch {
        // not worth blocking anyone over: they're asked again next time
      }
      if (next === "video") return setView("video");
      setView("closed");
      if (next === "read") router.push(`${guideFiles(role).page}#steps`);
      if (next === "skip") toast({ tone: "info", message: "You'll find the video and guide in the menu under your name." });
    });

  if (view === "closed" || !onDashboard) return null;

  if (view === "video") {
    return (
      <Modal
        open
        onClose={() => setView("closed")}
        title={g.title}
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => { setView("closed"); router.push(`${guideFiles(role).page}#steps`); }}>
              Read the steps
            </Button>
            <Button onClick={() => setView("closed")}>Done</Button>
          </>
        }
      >
        <GuideVideo role={role} autoPlay />
      </Modal>
    );
  }

  return (
    <Modal
      open
      onClose={() => choose("skip")}
      title={`Welcome, ${firstName}!`}
      description={[note, "How would you like to learn your way around?"].filter(Boolean).join(" ")}
      size="md"
      footer={
        <>
          {canTour && (
            <Button variant="tertiary" onClick={() => choose("tour")} disabled={pending}>
              Take a quick tour
            </Button>
          )}
          <Button variant="secondary" onClick={() => choose("skip")} disabled={pending}>
            Skip for now
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <Choice icon={CirclePlay} title="Watch the video" body={`${g.length}, with narration and subtitles.`} onClick={() => choose("video")} disabled={pending} autoFocus />
        <Choice icon={BookOpen} title="Read the steps" body="The same things in writing, at your own pace." onClick={() => choose("read")} disabled={pending} />
      </div>
    </Modal>
  );
}

function Choice({ icon: Icon, title, body, onClick, disabled, autoFocus }: { icon: LucideIcon; title: string; body: string; onClick: () => void; disabled: boolean; autoFocus?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      data-autofocus={autoFocus || undefined}
      className="flex w-full items-center gap-4 rounded-lg border border-divider p-4 text-left hover:border-brand-500 hover:bg-brand-50 disabled:opacity-60"
    >
      <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
        <Icon className="size-5" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-body-strong font-semibold text-primary">{title}</span>
        <span className="block text-body text-secondary">{body}</span>
      </span>
      <ChevronRight className="size-5 shrink-0 text-tertiary" aria-hidden />
    </button>
  );
}
