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
