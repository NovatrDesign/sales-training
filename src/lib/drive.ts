/**
 * Google Drive links on items. Trainers paste the share link of a file, folder, Doc, Sheet or Slides
 * deck; trainees see it inside the LMS through Google's own preview (which only works for people the
 * file is shared with, e.g. "Anyone at Novatr with the link") and can open it in Drive.
 */
const HOSTS = new Set(["drive.google.com", "docs.google.com"]);

/** The link, tidied, if it's a Google Drive or Docs link; otherwise null. */
export function driveLink(raw: string): string | null {
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    return null;
  }
  if (u.protocol !== "https:" || !HOSTS.has(u.hostname) || u.username || u.password) return null;
  return u.toString();
}

/** What a Drive link points at, for the icon and wording. */
export function driveKind(url: string): "folder" | "doc" | "sheet" | "slides" | "form" | "file" {
  const path = new URL(url).pathname;
  if (/\/folders\//.test(path) || /\/drive\/u\/\d+\/folders\//.test(path)) return "folder";
  if (path.startsWith("/document/")) return "doc";
  if (path.startsWith("/spreadsheets/")) return "sheet";
  if (path.startsWith("/presentation/")) return "slides";
  if (path.startsWith("/forms/")) return "form";
  return "file";
}

/**
 * The address to show the link in a frame: Drive's /preview page for files, Docs, Sheets and Slides,
 * the embedded folder view for folders. Null when it can't be framed (Forms open in a new tab).
 */
export function driveEmbed(url: string): string | null {
  const u = new URL(url);
  const path = u.pathname;
  const folder = path.match(/\/folders\/([\w-]+)/)?.[1];
  if (folder) return `https://drive.google.com/embeddedfolderview?id=${folder}#list`;
  const file = path.match(/^\/file\/d\/([\w-]+)/)?.[1] ?? (path === "/open" || path === "/uc" ? u.searchParams.get("id") : null);
  if (file && /^[\w-]+$/.test(file)) return `https://drive.google.com/file/d/${file}/preview`;
  const doc = path.match(/^\/(document|spreadsheets|presentation)\/d\/([\w-]+)/);
  if (doc) return `https://docs.google.com/${doc[1]}/d/${doc[2]}/preview`;
  return null;
}

export const DRIVE_LABEL: Record<ReturnType<typeof driveKind>, string> = {
  folder: "Google Drive folder",
  doc: "Google Doc",
  sheet: "Google Sheet",
  slides: "Google Slides",
  form: "Google Form",
  file: "Google Drive file",
};
