import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { get } from "@vercel/blob";
import { ALLOWED_TYPES } from "@/lib/uploads";

/*
 * Short-lived links to one stored file that work without signing in. Only used to let Microsoft's
 * Office viewer fetch a slide deck (or Word/Excel file) the viewer may already open, so the LMS can
 * show it instead of downloading it. Links are signed with AUTH_SECRET and expire after 15 minutes.
 */

const TTL_MS = 15 * 60 * 1000;
/** File types shown with Microsoft's viewer. */
export const OFFICE_EXT = /\.(pptx?|docx?|xlsx?)$/i;

const b64 = (b: Buffer | string) => Buffer.from(b).toString("base64url");
function sign(data: string) {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET is not set");
  return createHmac("sha256", secret).update(`file-view:${data}`).digest();
}

/** Split "/api/files/(local/)u/…" into the stored path. */
function stored(url: string): { pathname: string; local: boolean } | null {
  const m = /^\/api\/files\/(local\/)?(u\/[^?#]+)$/.exec(url);
  return m ? { pathname: m[2]!, local: !!m[1] } : null;
}

/** A public link to the file valid for 15 minutes, or null if the url isn't a stored file. */
export function signedFileLink(url: string, origin: string, now = Date.now()): string | null {
  const f = stored(url);
  if (!f) return null;
  const payload = b64(JSON.stringify({ p: f.pathname, l: f.local ? 1 : 0, e: now + TTL_MS }));
  const token = `${payload}.${b64(sign(payload))}`;
  return `${origin}/api/files/view/${token}/${encodeURIComponent(f.pathname.split("/").pop()!)}`;
}

export function verifyFileToken(token: string, now = Date.now()): { pathname: string; local: boolean } | null {
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return null;
  const want = sign(payload);
  const got = Buffer.from(sig, "base64url");
  if (got.length !== want.length || !timingSafeEqual(got, want)) return null;
  try {
    const d = JSON.parse(Buffer.from(payload, "base64url").toString()) as { p: string; l: number; e: number };
    if (typeof d.e !== "number" || d.e < now || typeof d.p !== "string" || !/^u\//.test(d.p) || d.p.includes("..")) return null;
    return { pathname: d.p, local: d.l === 1 };
  } catch {
    return null;
  }
}

/** Microsoft's embeddable Office viewer for a public link. */
export function officeViewerUrl(link: string) {
  return `https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(link)}`;
}

/** The stored bytes and type of a file, or null. */
export async function readStoredFile(pathname: string, local: boolean): Promise<{ body: ReadableStream<Uint8Array> | Buffer; type: string } | null> {
  if (local) {
    if (process.env.BLOB_READ_WRITE_TOKEN || process.env.NODE_ENV === "production") return null;
    try {
      const body = await readFile(path.join(process.cwd(), ".uploads", pathname));
      const ext = path.extname(pathname);
      return { body, type: Object.entries(ALLOWED_TYPES).find(([, e]) => e === ext)?.[0] ?? "application/octet-stream" };
    } catch {
      return null;
    }
  }
  const res = await get(pathname, { access: "private" }).catch(() => null);
  if (!res || res.statusCode !== 200) return null;
  return { body: res.stream, type: res.blob.contentType };
}

/**
 * For a page about to show an Office file: the Microsoft viewer address, or null where Microsoft
 * couldn't reach this server (localhost). Call only after checking the viewer may open the file.
 */
export async function officeViewerFor(url: string): Promise<string | null> {
  const { headers } = await import("next/headers");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  if (!host || /^(localhost|127\.|0\.0\.0\.0|\[::1\])/.test(host)) return null;
  const proto = h.get("x-forwarded-proto") ?? "https";
  const link = signedFileLink(url, `${proto}://${host}`);
  return link ? officeViewerUrl(link) : null;
}
