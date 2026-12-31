/** Every quiz and assessment allows one retake: two attempts at most, or one if its author chose no retake. */
export const MAX_ATTEMPTS = 2;

type Plan = { status: "active" | "completed" | "cancelled"; createdAt: Date };

/** What the item allows on its own. Items made when more were possible are held to the limit too. */
export const itemAttempts = (configured: number | undefined) => Math.min(configured ?? 1, MAX_ATTEMPTS);

/**
 * How many attempts a trainee gets in all: the item's own, plus one for each retraining plan with a
 * retake. Attempts already taken always count as allowed, and an open plan always has its retake
 * left, even for someone who had used more than the limit before it came in.
 */
export function attemptsAllowed(configured: number | undefined, plans: Plan[], startedAt: Date[]): number {
  const used = startedAt.length;
  const owed = plans.some((p) => p.status === "active" && !startedAt.some((t) => t >= p.createdAt));
  return Math.max(itemAttempts(configured) + plans.filter((p) => p.status !== "cancelled").length, used + (owed ? 1 : 0));
}
