/** Upload rules (PRD 5.4, Handoff §8): PDF, PPT, XLSX, PNG, JPG and others, up to 25 MB. */
export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;
export const ALLOWED_TYPES: Record<string, string> = {
  "application/pdf": ".pdf",
  "application/vnd.ms-powerpoint": ".ppt",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": ".pptx",
  "application/vnd.ms-excel": ".xls",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": ".xlsx",
  "application/msword": ".doc",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ".docx",
  "image/png": ".png",
  "image/jpeg": ".jpg",
};
export const ACCEPT_ATTR = Object.entries(ALLOWED_TYPES).flatMap(([t, e]) => [t, e]).join(",");
export const ALLOWED_LABEL = "PDF, PPT, XLSX, DOC, PNG or JPG, up to 25 MB";

export function checkFile(f: { type: string; size: number }): string | null {
  if (!ALLOWED_TYPES[f.type]) return `That file type isn't allowed. Use ${ALLOWED_LABEL}.`;
  if (f.size > MAX_UPLOAD_BYTES) return "That file is over 25 MB.";
  return null;
}

/* ───────────── Private file paths ─────────────
 * Every stored file lives at  u/<uploader id>/<kind>/<safe file name>  and is only ever linked
 * through the app at  /api/files/<path>  (or /api/files/local/<path> in local development),
 * which checks who is asking before streaming it. Storage URLs are never sent to the browser.
 */
export type UploadKind = "submissions" | "queries" | "content";
export const UPLOAD_KINDS: UploadKind[] = ["submissions", "queries", "content"];
/** Kinds only trainers and admins may upload (program PDFs and slides). */
export const STAFF_ONLY_KINDS: UploadKind[] = ["content"];
const PATH_RE = /^u\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/(submissions|queries|content)\/([A-Za-z0-9][A-Za-z0-9._-]{0,200})$/;

export function parseFilePath(pathname: string): { ownerId: string; kind: UploadKind } | null {
  const m = PATH_RE.exec(pathname);
  return m ? { ownerId: m[1]!, kind: m[2] as UploadKind } : null;
}

/** A storage-safe version of a file name; the original name is kept separately for display. */
export function safeFileName(name: string) {
  const dot = name.lastIndexOf(".");
  const ext = dot > 0 ? name.slice(dot).toLowerCase().replace(/[^.a-z0-9]/g, "") : "";
  const base = (dot > 0 ? name.slice(0, dot) : name).replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^[^A-Za-z0-9]+/, "").slice(0, 80);
  return (base || "file") + ext;
}

export const fileUrl = (pathname: string, local = false) => `/api/files/${local ? "local/" : ""}${pathname}`;

/** The uploader of an app file link, or null if the link isn't one of ours. */
export function fileUrlOwner(url: string): string | null {
  const m = /^\/api\/files\/(?:local\/)?(.+)$/.exec(url);
  return m ? (parseFilePath(m[1]!)?.ownerId ?? null) : null;
}
