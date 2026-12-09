/** Quick tags in the rating modal (PRD 4, Rate this lecture). */
export const RATING_TAGS = ["Clear", "Good examples", "Too long", "Audio issues"] as const;
export type RatingTag = (typeof RATING_TAGS)[number];

/** Lectures and live sessions can be rated, when the item allows it. */
export const rateable = (a: { type: string; allowRatings: boolean }) => a.allowRatings && (a.type === "lecture" || a.type === "reading" || a.type === "qa");

/** 4.25 → "4.3" */
export const starsLabel = (n: number) => (Math.round(n * 10) / 10).toFixed(1);
