/**
 * Work a trainee has handed over: it's the trainer's turn, not theirs. The dashboard, Training
 * Studio and lock messages all use this, so they say the same thing.
 */
export type TrainerStep = "review" | "marking" | "requested" | "opens";

type Item = { completed: boolean; status: string; approval: string | null; activity: { type: string } };

/** What an unfinished item is waiting on the trainer for, or null when it's the trainee's turn. */
export function trainerStep(i: Item): TrainerStep | null {
  if (i.completed) return null;
  if (i.status === "submitted") return i.activity.type === "assessment" ? "marking" : "review";
  if (i.approval === "requested") return "requested";
  if (i.approval === "batch") return "opens";
  return null;
}

export const WITH_TRAINER = "With your trainer" as const;

export const STEP_LINE: Record<TrainerStep, string> = {
  review: "Submitted. Waiting for your trainer to review it",
  marking: "Submitted. Waiting for your trainer to mark it",
  requested: "You've asked to start. Waiting for your trainer to open it",
  opens: "Waiting for your trainer to open it",
};

/** Why the next day is still shut, when the trainee has already done their part. */
export const lockedByTrainer = (step: TrainerStep, label: string) => `Opens after your trainer ${step === "review" ? "reviews" : step === "marking" ? "marks" : "opens"} ${label}`;

/**
 * Everything with the trainer. Tests the trainer opens when it's time only count once the trainee
 * has nothing else to do. `only` means nothing is left for the trainee: `counted` are the items
 * the program needs.
 */
export function withTrainer<T extends Item>(items: T[], counted: T[], hasNext: boolean): { items: T[]; only: boolean } {
  const waiting = items.filter((i) => {
    const step = trainerStep(i);
    return !!step && (step !== "opens" || !hasNext);
  });
  const left = counted.filter((i) => !i.completed);
  return { items: waiting, only: !hasNext && left.length > 0 && left.every((i) => trainerStep(i)) };
}

/** A day where all that's left is with the trainer. */
export function dayWithTrainer(items: Item[]): boolean {
  const left = items.filter((i) => !i.completed);
  return left.length > 0 && left.every((i) => trainerStep(i));
}

export const itemsWithTrainer = (n: number) => `${n} ${n === 1 ? "item" : "items"} with your trainer`;
