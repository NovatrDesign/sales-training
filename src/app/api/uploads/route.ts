import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { auth } from "@/auth";
import { eq } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { ALLOWED_TYPES, MAX_PHOTO_BYTES, MAX_UPLOAD_BYTES, PHOTO_TYPES, STAFF_ONLY_KINDS, UPLOAD_KINDS, checkUpload, fileUrl, parseFilePath, type UploadKind } from "@/lib/uploads";

/** Trainees can't upload program content. */
async function mayUpload(userId: string, kind: UploadKind) {
  if (!STAFF_ONLY_KINDS.includes(kind)) return true;
  const u = await db.query.users.findFirst({ where: eq(s.users.id, userId), columns: { role: true, status: true } });
  return !!u && u.role !== "trainee" && u.status !== "deactivated";
}

export const runtime = "nodejs";

/** The storage folder the signed-in user may upload into. */
export async function GET() {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  return NextResponse.json({ prefix: `u/${session.user.id}` }, { headers: { "Cache-Control": "no-store" } });
}

/**
 * Two modes:
 *  - Production (BLOB_READ_WRITE_TOKEN set): issues client-upload tokens for the PRIVATE Blob
 *    store, only for paths under the uploader's own folder.
 *  - Local dev: accepts multipart and writes to ./.uploads.
 * Files are read back only through /api/files, which checks permissions.
 * TODO before launch: virus scanning of uploaded files (PRD §10) is not implemented yet.
 */
export async function POST(req: Request) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  if (process.env.BLOB_READ_WRITE_TOKEN) {
    const body = (await req.json()) as HandleUploadBody;
    try {
      const result = await handleUpload({
        body,
        request: req,
        onBeforeGenerateToken: async (pathname) => {
          const parsed = parseFilePath(pathname);
          if (parsed?.ownerId !== userId) throw new Error("You can only upload to your own folder.");
          if (!(await mayUpload(userId, parsed.kind))) throw new Error("You can't upload this kind of file.");
          return {
            allowedContentTypes: Object.keys(parsed.kind === "photos" ? PHOTO_TYPES : ALLOWED_TYPES),
            maximumSizeInBytes: parsed.kind === "photos" ? MAX_PHOTO_BYTES : MAX_UPLOAD_BYTES,
            addRandomSuffix: true,
            tokenPayload: JSON.stringify({ userId }),
          };
        },
        onUploadCompleted: async () => {},
      });
      return NextResponse.json(result);
    } catch (e) {
      return NextResponse.json({ error: (e as Error).message }, { status: 400 });
    }
  }

  if (process.env.NODE_ENV === "production") return NextResponse.json({ error: "Uploads are not configured" }, { status: 500 });
  const form = await req.formData();
  const file = form.get("file");
  const kind = String(form.get("kind") ?? "") as UploadKind;
  if (!(file instanceof File)) return NextResponse.json({ error: "No file" }, { status: 400 });
  if (!UPLOAD_KINDS.includes(kind)) return NextResponse.json({ error: "Unknown upload type" }, { status: 400 });
  if (!(await mayUpload(userId, kind))) return NextResponse.json({ error: "You can't upload this kind of file." }, { status: 403 });
  const problem = checkUpload(file, kind);
  if (problem) return NextResponse.json({ error: problem }, { status: 400 });
  const pathname = `u/${userId}/${kind}/${randomUUID()}${ALLOWED_TYPES[file.type]}`;
  const target = path.join(process.cwd(), ".uploads", pathname);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, Buffer.from(await file.arrayBuffer()));
  return NextResponse.json({ url: fileUrl(pathname, true), name: file.name, size: file.size, contentType: file.type });
}
