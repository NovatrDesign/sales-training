import { OFFICE_FILE } from "./uploads";

/** Resource library: files and links people can come back to, such as call scripts, brochures and templates. */

export const RESOURCE_CATEGORIES = ["Call scripts", "Brochures", "Pricing", "Templates", "Other"] as const;
export type ResourceCategory = (typeof RESOURCE_CATEGORIES)[number];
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
/** Office files download; PDFs, images and links open in a tab. */
export const downloads = (fileUrl: string | null) => !!fileUrl && OFFICE_FILE.test(fileUrl);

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
