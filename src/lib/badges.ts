export type BadgeKey = "first_step" | "quiz_whiz" | "full_marks" | "bounce_back" | "part_done" | "on_a_roll" | "curious_cat" | "finish_line";
export type EarnedBadge = { key: BadgeKey; name: string; how: string; won: string; at: string | null };

/** Days in a row for "On a roll". */
export const ROLL = 3;

type Tries = { at: Date; score: number | null }[];
export type BadgeFacts = {
  /** "Day", "Module"… */
  unit: string;
  units: number;
  passMark: number | null;
  /** when each activity was finished */
  finished: Date[];
  /** submitted attempts per quiz, assessment or assignment, oldest first, scored out of 100 */
  tries: Tries[];
  hasScored: boolean;
  /** when each finished day or module was finished */
  unitsDone: Date[];
  programDone: Date | null;
  rollReached: Date | null;
  firstQuestion: Date | null;
};

const earliest = (d: (Date | null | undefined)[]) => {
  const t = d.filter((x): x is Date => !!x).sort((a, b) => a.getTime() - b.getTime());
  return t[0] ?? null;
};

/** Every badge this program can give, with when it was earned. Worked out from what's recorded, so nothing extra is stored. */
export function workOutBadges(f: BadgeFacts): EarnedBadge[] {
  const pass = f.passMark ?? 70;
  const unit = f.unit.toLowerCase();
  const passed = (x: { score: number | null }) => x.score != null && x.score >= pass;
  const at: Record<BadgeKey, Date | null> = {
    first_step: earliest(f.finished),
    quiz_whiz: earliest(f.tries.map((t) => (t[0] && passed(t[0]) ? t[0].at : null))),
    full_marks: earliest(f.tries.flatMap((t) => t.filter((x) => x.score != null && x.score >= 100).map((x) => x.at))),
    bounce_back: earliest(f.tries.map((t) => (t[0]?.score != null && !passed(t[0]) ? t.find(passed)?.at : null))),
    part_done: earliest(f.unitsDone),
    on_a_roll: f.rollReached,
    curious_cat: f.firstQuestion,
    finish_line: f.programDone,
  };
  const all: { key: BadgeKey; name: string; how: string; won: string; offered: boolean }[] = [
    { key: "first_step", name: "First step", how: "Finish your first activity", won: "You finished your first activity.", offered: true },
    { key: "quiz_whiz", name: "Quiz whiz", how: "Pass a test on your first try", won: "You passed on your first try.", offered: f.hasScored },
    { key: "full_marks", name: "Full marks", how: "Score 100%", won: "You scored 100%.", offered: f.hasScored },
    { key: "bounce_back", name: "Bounce back", how: "Pass on a later try", won: "You tried again, and passed.", offered: f.hasScored },
    { key: "part_done", name: `${f.unit} done`, how: `Finish everything in a ${unit}`, won: `You finished a whole ${unit}.`, offered: true },
    // a two-day program can't give a three-day streak, so it doesn't ask for one
    { key: "on_a_roll", name: "On a roll", how: `Learn ${ROLL} days in a row`, won: `You learned ${ROLL} days in a row.`, offered: f.units >= ROLL },
    { key: "curious_cat", name: "Curious cat", how: "Ask your trainer a question", won: "You asked your trainer a question.", offered: true },
    { key: "finish_line", name: "Finish line", how: "Complete the program", won: "You completed the program.", offered: true },
  ];
  return all.filter((b) => b.offered || at[b.key]).map(({ offered: _, ...b }) => ({ ...b, at: at[b.key]?.toISOString() ?? null }));
}
