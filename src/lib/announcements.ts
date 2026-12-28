/** Announcements: one message from the training team to a batch, several batches or every trainee. */

export type AnnouncementState = "scheduled" | "live" | "ended";
/** Dates are "2026-12-28" in IST; the last day is included. */
export const announcementState = (a: { showOn: string; endsOn: string | null }, today: string): AnnouncementState =>
  a.showOn > today ? "scheduled" : a.endsOn && a.endsOn < today ? "ended" : "live";

export const TITLE_MAX = 100;
export const BODY_MAX = 1000;
export const LABEL_MAX = 40;

/** Portal pages a button can open. Anything else is a web link. */
export const LINK_PAGES = [
  { href: "/learn/studio", label: "Training Studio" },
  { href: "/learn/performance", label: "Performance" },
  { href: "/learn/queries", label: "Queries" },
] as const;

/** Only a listed portal page or an http(s) address: never javascript:, data: or another portal path. */
export function safeLink(raw: string): string | null {
  const v = raw.trim();
  if (LINK_PAGES.some((p) => p.href === v)) return v;
  try {
    const u = new URL(v);
    return (u.protocol === "https:" || u.protocol === "http:") && u.hostname.includes(".") ? u.toString() : null;
  } catch {
    return null;
  }
}

/** Important ones first, then the newest. */
export const byImportance = <T extends { important: boolean; showOn: string; createdAt: Date }>(xs: T[]): T[] =>
  [...xs].sort((a, b) => Number(b.important) - Number(a.important) || b.showOn.localeCompare(a.showOn) || b.createdAt.getTime() - a.createdAt.getTime());

/** Changing or removing one: admins always; a trainer only their own, while it goes to nobody outside their batches. */
export function mayChange(user: { id: string; role: string }, a: { authorId: string; everyone: boolean; batchIds: string[] }, ownBatches: ReadonlySet<string>): boolean {
  if (user.role === "admin") return true;
  return user.role === "trainer" && a.authorId === user.id && !a.everyone && a.batchIds.every((id) => ownBatches.has(id));
}

/** The link in its notifications, so they can be found again. */
export const noticeHref = (id: string) => `/learn/announcements#${id}`;
