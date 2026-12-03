import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { auth } from "@/auth";
import { ALLOWED_TYPES, MAX_UPLOAD_BYTES, checkFile } from "@/lib/uploads";

export const runtime = "nodejs";

/**
 * Two modes:
 *  - Production (BLOB_READ_WRITE_TOKEN set): issues Vercel Blob client-upload tokens, so files
 *    go straight from the browser to Blob storage (Vercel functions cap bodies at 4.5 MB).
 *  - Local dev: accepts multipart and writes to ./.uploads, served by /api/uploads/[key].
 * TODO before launch: virus scanning of uploaded files (PRD §10) is not implemented yet.
 */
export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  if (process.env.BLOB_READ_WRITE_TOKEN) {
    const body = (await req.json()) as HandleUploadBody;
    const result = await handleUpload({
      body,
      request: req,
      onBeforeGenerateToken: async () => ({
        allowedContentTypes: Object.keys(ALLOWED_TYPES),
        maximumSizeInBytes: MAX_UPLOAD_BYTES,
        addRandomSuffix: true,
        tokenPayload: JSON.stringify({ userId: session.user.id }),
      }),
      onUploadCompleted: async () => {},
    });
    return NextResponse.json(result);
  }

  if (process.env.NODE_ENV === "production") return NextResponse.json({ error: "Uploads are not configured" }, { status: 500 });
  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "No file" }, { status: 400 });
  const problem = checkFile(file);
  if (problem) return NextResponse.json({ error: problem }, { status: 400 });
  const key = `${randomUUID()}${ALLOWED_TYPES[file.type]}`;
  const dir = path.join(process.cwd(), ".uploads");
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, key), Buffer.from(await file.arrayBuffer()));
  return NextResponse.json({ url: `/api/uploads/${key}`, name: file.name, size: file.size, contentType: file.type });
}
