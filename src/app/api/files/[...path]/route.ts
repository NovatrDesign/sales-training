import { readFile } from "node:fs/promises";
import path from "node:path";
import { eq } from "drizzle-orm";
import { get } from "@vercel/blob";
import { auth } from "@/auth";
import { db, schema as s } from "@/db";
import { VIEWER_HEADER } from "@/lib/resources";
import { ALLOWED_TYPES, fileUrl, parseFilePath } from "@/lib/uploads";
import { fileAccess } from "@/server/files";

export const runtime = "nodejs";

/** Types the browser may show in a tab; everything else downloads. None of these can run scripts. */
const INLINE = new Set(["application/pdf", "image/png", "image/jpeg"]);
const notFound = () => new Response("Not found", { status: 404 });

/**
 * Serves a stored file after checking the viewer may see it (see fileAccess). Answers 404 rather
 * than 403 so the response doesn't reveal whether a file exists.
 */
export async function GET(req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const segs = [...(await params).path];
  const local = segs[0] === "local";
  if (local) segs.shift();
  const pathname = segs.join("/");
  const parsed = parseFilePath(pathname);
  if (!parsed) return notFound();

  const session = await auth();
  if (!session?.user?.id) return new Response("Sign in to open this file", { status: 401 });
  const viewer = await db.query.users.findFirst({ where: eq(s.users.id, session.user.id) });
  if (!viewer || viewer.status === "deactivated") return new Response("Sign in to open this file", { status: 401 });
  const access = await fileAccess(viewer, parsed.ownerId, fileUrl(pathname, local));
  if (!access) return notFound();
  // view only: the portal's viewers send this header, a browser opening or saving the address doesn't
  if (access === "view" && !req.headers.get(VIEWER_HEADER)) return new Response("This file can only be viewed inside the portal.", { status: 403, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  const save = access === "full" && new URL(req.url).searchParams.has("download");

  let body: ReadableStream<Uint8Array> | Buffer;
  let type: string;
  if (local) {
    if (process.env.BLOB_READ_WRITE_TOKEN || process.env.NODE_ENV === "production") return notFound();
    try {
      body = await readFile(path.join(process.cwd(), ".uploads", pathname));
    } catch {
      return notFound();
    }
    const ext = path.extname(pathname);
    type = Object.entries(ALLOWED_TYPES).find(([, e]) => e === ext)?.[0] ?? "application/octet-stream";
  } else {
    const res = await get(pathname, { access: "private" }).catch(() => null);
    if (!res || res.statusCode !== 200) return notFound();
    body = res.stream;
    type = res.blob.contentType;
  }

  const name = pathname.split("/").pop()!;
  return new Response(body as BodyInit, {
    headers: {
      "Content-Type": INLINE.has(type) ? type : "application/octet-stream",
      "Content-Disposition": `${INLINE.has(type) && !save ? "inline" : "attachment"}; filename="${name}"`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
}
