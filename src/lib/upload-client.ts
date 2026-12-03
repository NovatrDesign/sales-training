import { upload } from "@vercel/blob/client";
import type { SubmissionFile } from "@/db/schema";
import { fileUrl, safeFileName, type UploadKind } from "./uploads";

/**
 * Uploads one file for the signed-in user and returns the record to save. In production the
 * browser sends the file straight to private Vercel Blob storage (functions cap bodies at
 * 4.5 MB); locally it posts to /api/uploads, which writes to ./.uploads.
 */
export async function uploadFile(file: File, kind: UploadKind, opts: { blobEnabled: boolean; onProgress?: (pct: number) => void }): Promise<SubmissionFile> {
  if (opts.blobEnabled) {
    const r = await fetch("/api/uploads");
    if (!r.ok) throw new Error("You need to be signed in to upload.");
    const { prefix } = (await r.json()) as { prefix: string };
    const blob = await upload(`${prefix}/${kind}/${safeFileName(file.name)}`, file, {
      access: "private",
      handleUploadUrl: "/api/uploads",
      onUploadProgress: (p) => opts.onProgress?.(p.percentage),
    });
    return { name: file.name, size: file.size, url: fileUrl(blob.pathname), contentType: file.type };
  }
  return new Promise<SubmissionFile>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/uploads");
    xhr.upload.onprogress = (e) => e.lengthComputable && opts.onProgress?.((e.loaded / e.total) * 100);
    xhr.onload = () => {
      const body = JSON.parse(xhr.responseText || "{}");
      if (xhr.status < 300) resolve(body);
      else reject(new Error(body.error ?? "Upload failed"));
    };
    xhr.onerror = () => reject(new Error("Upload failed. Check your connection."));
    const fd = new FormData();
    fd.append("file", file);
    fd.append("kind", kind);
    xhr.send(fd);
  });
}
