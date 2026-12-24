import { Check, Flame } from "lucide-react";
import { Card, CardLink } from "@/components/ui/card";
import type { EarnedBadge } from "@/lib/badges";
import { cn } from "@/lib/cn";
import type { Streak, WeekDay } from "@/lib/streak";
import { BadgeSign } from "./badge-sign";

const NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];
const SAID: Record<WeekDay["state"], string> = { done: "done", missed: "missed", today: "today", ahead: "still to come", nothing: "nothing to do" };

function streakNote(s: Streak) {
  if (s.days === 0) return "Finish one thing today to start a streak.";
  if (s.activeToday) return "Today counts. Weekends never break your streak.";
  return "Finish one thing today to keep it going.";
}

/** The dashboard's streak and latest badges. */
export function StreakCard({ streak, badges }: { streak: Streak; badges: EarnedBadge[] }) {
  const won = badges.filter((b) => b.at).sort((a, b) => b.at!.localeCompare(a.at!));
  const show = [...won, ...badges.filter((b) => !b.at)].slice(0, 4);
  const on = streak.days > 0;
  return (
    <Card title="Your streak" titleId="streak-title" action={<CardLink href="/learn/performance#badges">All badges</CardLink>}>
      <div className="flex items-center gap-3">
        <Flame className={cn("size-9 shrink-0", on ? "fill-[#ffd400] text-[#ff7a1a]" : "text-placeholder")} strokeWidth={1.8} aria-hidden />
        <div>
          <p className="text-title-lg font-bold text-primary">
            {streak.days} {streak.days === 1 ? "day" : "days"}
            <span className="ml-1.5 text-[13px] font-medium text-tertiary">in a row</span>
          </p>
          <p className="text-caption text-secondary">{streakNote(streak)}</p>
        </div>
      </div>
      <ol className="mt-4 grid grid-cols-5 gap-2" aria-label="This week">
        {streak.week.map((d, i) => (
          <li key={d.ymd} className="flex flex-col items-center gap-1.5">
            <span
              className={cn(
                "flex h-8 w-full items-center justify-center rounded-md",
                d.state === "done" ? "bg-[#ffd400] text-[#1d1b16]" : d.state === "today" ? "border-2 border-brand-500 bg-brand-50" : "bg-mutedbg",
              )}
            >
              {d.state === "done" && <Check className="size-4" strokeWidth={3} aria-hidden />}
            </span>
            <span className={cn("text-caption", d.state === "today" ? "font-semibold text-brand-600" : "text-muted")} aria-hidden>
              {d.letter}
            </span>
            <span className="sr-only">
              {NAMES[i]}: {SAID[d.state]}
            </span>
          </li>
        ))}
      </ol>
      <div className="mt-4 border-t border-divider pt-4">
        <p className="text-caption text-muted">
          {won.length} of {badges.length} badges earned
        </p>
        <ul className="mt-2 flex justify-between gap-1">
          {show.map((b) => (
            <li key={b.key} title={b.at ? `${b.name}: ${b.won}` : `${b.name}: ${b.how}`}>
              <BadgeSign badge={b.key} earned={!!b.at} size={56} />
              <span className="sr-only">
                {b.name}, {b.at ? "earned" : "not earned yet"}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </Card>
  );
}
