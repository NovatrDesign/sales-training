import { driveEmbed, driveLink } from "./drive";
import { OFFICE_FILE } from "./uploads";

/** Resource library: files and links people can come back to, such as call scripts, brochures and templates. */

export const OTHER = "Other";
/** Always offered; people can also write their own under "Other". */
export const RESOURCE_CATEGORIES = ["Call scripts", "Brochures", "Pricing", "Templates"];
export const CATEGORY_MAX = 30;
/** Tabs trainees already have, so a category can't be called that. */
const TAKEN = ["all", "saved"];
export const categoryAllowed = (name: string) => !TAKEN.includes(name.trim().toLowerCase());

/** The name to save: spelled as it already is somewhere, so "price lists" and "Price lists" stay one category. */
export function tidyCategory(raw: string, used: string[]): string {
  const name = raw.trim().replace(/\s+/g, " ") || OTHER;
  return [...RESOURCE_CATEGORIES, OTHER, ...used].find((c) => c.toLowerCase() === name.toLowerCase()) ?? name;
}

/** Every category in use or always offered: the usual ones, then people's own by name, then "Other". */
export function categoryList(used: string[], onlyUsed = false): string[] {
  const own = [...new Set(used)].filter((c) => !RESOURCE_CATEGORIES.includes(c) && c !== OTHER).sort((a, b) => a.localeCompare(b));
  const all = [...RESOURCE_CATEGORIES, ...own, OTHER];
  return onlyUsed ? all.filter((c) => used.includes(c)) : all;
}
export const RESOURCE_AUDIENCES = ["everyone", "batches", "trainers"] as const;
export type ResourceAudience = (typeof RESOURCE_AUDIENCES)[number];

export const RESOURCE_TITLE_MAX = 100;
export const RESOURCE_BODY_MAX = 300;
const NEW_FOR_MS = 7 * 86_400_000;

export type ResourceKind = "pdf" | "word" | "slides" | "sheet" | "image" | "link";
export const KIND_LABEL: Record<ResourceKind, string> = { pdf: "PDF", word: "Word", slides: "Slides", sheet: "Sheet", image: "Image", link: "Link" };

export function resourceKind(r: { fileUrl: string | null }): ResourceKind {
  const ext = r.fileUrl?.split(".").pop()?.toLowerCase() ?? "";
  if (!r.fileUrl) return "link";
  if (/^docx?$/.test(ext)) return "word";
  if (/^pptx?$/.test(ext)) return "slides";
  if (/^xlsx?$/.test(ext)) return "sheet";
  if (/^(png|jpe?g)$/.test(ext)) return "image";
  return "pdf";
}
/** The YouTube video in a link, or null. */
export function youtubeVideo(raw: string): string | null {
  const url = webLink(raw);
  if (!url) return null;
  const u = new URL(url);
  const host = u.hostname.replace(/^(www|m)\./, "");
  const id = host === "youtu.be" ? u.pathname.slice(1) : host === "youtube.com" ? (u.searchParams.get("v") ?? /^\/(?:embed|shorts|live)\/([^/]+)/.exec(u.pathname)?.[1]) : null;
  return id && /^[\w-]{11}$/.test(id) ? id : null;
}

/** How the portal shows it. "website" can't be shown inside the portal, so it's a button to the site. */
export type ResourceView = "pdf" | "image" | "office" | "drive" | "youtube" | "website";
export function resourceView(r: { fileUrl: string | null; linkUrl: string | null }): ResourceView {
  if (r.fileUrl) return OFFICE_FILE.test(r.fileUrl) ? "office" : resourceKind(r) === "image" ? "image" : "pdf";
  const drive = r.linkUrl ? driveLink(r.linkUrl) : null;
  if (drive && driveEmbed(drive)) return "drive";
  return r.linkUrl && youtubeVideo(r.linkUrl) ? "youtube" : "website";
}

/**
 * Microsoft's viewer, the only way to show Word, PowerPoint and Excel files, always has its own
 * download option. So these need downloads allowed; otherwise they have to be uploaded as a PDF.
 */
export const needsDownload = (fileUrl: string | null) => !!fileUrl && OFFICE_FILE.test(fileUrl);

/** Sent by the portal's own viewers. A view-only file isn't served without it, so its address alone opens nothing. */
export const VIEWER_HEADER = "x-portal-viewer";

export const isNew = (contentAt: Date, now = new Date()) => now.getTime() - contentAt.getTime() < NEW_FOR_MS;

/** The address of a web page, or null for anything that isn't http(s). */
export function webLink(raw: string): string | null {
  try {
    const u = new URL(raw.trim());
    return (u.protocol === "https:" || u.protocol === "http:") && u.hostname.includes(".") ? u.toString() : null;
  } catch {
    return null;
  }
}

/** Every word has to be somewhere in the name, description or category. */
export function searchResources<T extends { title: string; description: string; category: string }>(items: T[], query: string): T[] {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return items;
  return items.filter((r) => {
    const text = `${r.title} ${r.description} ${r.category}`.toLowerCase();
    return words.every((x) => text.includes(x));
  });
}

/** Changing or removing one: admins any; trainers only what they added. */
export const mayChangeResource = (user: { id: string; role: string }, r: { authorId: string }) => user.role === "admin" || (user.role === "trainer" && r.authorId === user.id);
