/** Quick tags in the rating modal (PRD 4, Rate this lecture). */
export const RATING_TAGS = ["Clear", "Good examples", "Too long", "Audio issues"] as const;
export type RatingTag = (typeof RATING_TAGS)[number];

/** Lectures and live sessions can be rated, when the item allows it. */
export const rateable = (a: { type: string; allowRatings: boolean }) => a.allowRatings && (a.type === "lecture" || a.type === "reading" || a.type === "qa");

/**
 * Ratings and feedback are anonymous, so averages, tags and comments stay hidden until this many
 * different people have answered. With one or two answers, anyone who knows the batch could tell
 * whose they are. The number of answers still shows.
 */
export const MIN_RESPONDENTS = 3;
export const HIDDEN_NOTE = `Shows after ${MIN_RESPONDENTS} people answer`;

/** Whether enough different people answered to show the results. One person can rate several items. */
export const enoughPeople = (userIds: Iterable<string>) => new Set(userIds).size >= MIN_RESPONDENTS;

/** 4.25 → "4.3" */
export const starsLabel = (n: number) => (Math.round(n * 10) / 10).toFixed(1);
