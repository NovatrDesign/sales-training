import type { Pose } from "./sketch";

/** One thing worth doing first, in plain facts. Never a joke, a cheer or a telling-off. */
export type Brief = { pose: Extract<Pose, "laptop" | "peek">; title: string; body: string; action: { label: string; href: string } | null };

const HOUR = 3_600_000;
const n = (k: number, one: string, many = `${one}s`) => `${k} ${k === 1 ? one : many}`;

/** "3 hours", "2 days": how long something has waited. */
export function waited(since: Date, now: Date) {
  const mins = Math.max(0, Math.floor((now.getTime() - since.getTime()) / 60_000));
  if (mins < 1) return "less than a minute";
  if (mins < 60) return n(mins, "minute");
  if (mins < 60 * 24) return n(Math.floor(mins / 60), "hour");
  return n(Math.floor(mins / (60 * 24)), "day");
}

const first = (name: string) => name.trim().split(/\s+/)[0] || name;
/** "Asha's", "Dhruvs'": names ending in s take the apostrophe alone */
const whose = (name: string) => (/s$/i.test(name) ? `${name}'` : `${name}'s`);

export type TrainerFacts = {
  /** the submission that has waited longest */
  review: { id: string; title: string; trainee: string; submittedAt: Date } | null;
  /** the open query that has waited longest */
  query: { id: string; from: string; createdAt: Date } | null;
  /** the trainee who needs help most */
  help: { userId: string; name: string; issue: string | null } | null;
  /** batches running today */
  running: number;
};

/** What a trainer should open first: reviews over 48 hours, then questions, then other reviews, then trainees who need help. */
export function trainerBrief(f: TrainerFacts, now: Date): Brief {
  const review: Brief | null = f.review && {
    pose: "laptop",
    title: `Start with ${whose(first(f.review.trainee))} work`,
    body: `“${f.review.title}” has waited ${waited(f.review.submittedAt, now)} for your review.`,
    action: { label: "Review it", href: `/train/reviews/${f.review.id}` },
  };
  if (review && now.getTime() - f.review!.submittedAt.getTime() > 48 * HOUR) return review;
  if (f.query)
    return {
      pose: "laptop",
      title: `${first(f.query.from)} is waiting for an answer`,
      body: `The question came in ${waited(f.query.createdAt, now)} ago.`,
      action: { label: "Reply", href: `/train/queries/${f.query.id}` },
    };
  if (review) return review;
  if (f.help)
    return {
      pose: "laptop",
      title: `Check in with ${first(f.help.name)}`,
      body: `${f.help.issue ? `${f.help.issue}. ` : ""}No reviews or queries are waiting.`,
      action: { label: "See their progress", href: `/train/trainees/${f.help.userId}` },
    };
  return { pose: "peek", title: "Nothing needs you right now", body: f.running ? "Reviews and queries are clear, and everyone is on track." : "Reviews and queries are clear, and no batch is running today.", action: null };
}

export type AdminFacts = {
  /** the program that has waited longest for approval */
  approval: { id: string; name: string; by: string | null; submittedAt: Date } | null;
  /** queries only an admin will answer */
  queries: number;
  /** the department with the most learners at risk */
  risk: { id: string; name: string; learners: number; completion: number | null; expected: number | null } | null;
};

/** What an admin should open first: programs waiting on them, then queries, then the department that needs help most. */
export function adminBrief(f: AdminFacts, now: Date): Brief {
  if (f.approval)
    return {
      pose: "laptop",
      title: `${f.approval.name} is waiting for your approval`,
      body: `${f.approval.by ? `${f.approval.by} sent it` : "It was sent"} ${waited(f.approval.submittedAt, now)} ago. It goes live once you approve it.`,
      action: { label: "Open the program", href: `/admin/programs/${f.approval.id}` },
    };
  if (f.queries)
    return {
      pose: "laptop",
      title: `${n(f.queries, "query is", "queries are")} waiting for an admin`,
      body: `Answer ${f.queries === 1 ? "it, or hand it" : "them, or hand them"} to a trainer.`,
      action: { label: "Open queries", href: "/admin/queries" },
    };
  if (f.risk) {
    const { completion: c, expected: e } = f.risk;
    const behind = c != null && e != null && c < e ? ` The department is at ${c}%, and ${e}% was expected by today.` : "";
    return {
      pose: "laptop",
      title: `${f.risk.name} needs a look`,
      body: `${n(f.risk.learners, "learner is", "learners are")} at risk.${behind}`,
      action: { label: "See the department", href: `/admin/departments/${f.risk.id}` },
    };
  }
  return { pose: "peek", title: "Nothing needs you right now", body: "No approvals or queries are waiting, and no learner is at risk.", action: null };
}
