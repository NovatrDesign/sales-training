"use client";

import { useRef, useState } from "react";
import { FileText, Trash2, UploadCloud } from "lucide-react";
import { upload } from "@vercel/blob/client";
import { ACCEPT_ATTR, ALLOWED_LABEL, checkFile } from "@/lib/uploads";
import { ProgressBar } from "@/components/ui/progress";
import { cn } from "@/lib/cn";
import type { SubmissionFile } from "@/db/schema";

const fmtSize = (b: number) => (b > 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

/** FileDropzone (Handoff §4.3, §8): drag and drop or click; name, size, progress; rejects wrong type or >25 MB before upload. */
export function FileDropzone({ files, onChange, blobEnabled, disabled }: { files: SubmissionFile[]; onChange: (f: SubmissionFile[]) => void; blobEnabled: boolean; disabled?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState<{ name: string; size: number; pct: number } | null>(null);

  const send = async (file: File) => {
    const problem = checkFile(file);
    if (problem) return setError(problem);
    setError(null);
    setUploading({ name: file.name, size: file.size, pct: 0 });
    try {
      let result: SubmissionFile;
      if (blobEnabled) {
        const blob = await upload(`submissions/${file.name}`, file, {
          access: "public",
          handleUploadUrl: "/api/uploads",
          onUploadProgress: (p) => setUploading((u) => u && { ...u, pct: p.percentage }),
        });
        result = { name: file.name, size: file.size, url: blob.url, contentType: file.type };
      } else {
        result = await new Promise<SubmissionFile>((resolve, reject) => {
          const xhr = new XMLHttpRequest();
          xhr.open("POST", "/api/uploads");
          xhr.upload.onprogress = (e) => e.lengthComputable && setUploading((u) => u && { ...u, pct: (e.loaded / e.total) * 100 });
          xhr.onload = () => (xhr.status < 300 ? resolve(JSON.parse(xhr.responseText)) : reject(new Error(JSON.parse(xhr.responseText || "{}").error ?? "Upload failed")));
          xhr.onerror = () => reject(new Error("Upload failed. Check your connection."));
          const fd = new FormData();
          fd.append("file", file);
          xhr.send(fd);
        });
      }
      onChange([...files, result]);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setUploading(null);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      {!disabled && (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDrag(true);
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDrag(false);
            const f = e.dataTransfer.files[0];
            if (f) void send(f);
          }}
          className={cn("flex flex-col items-center rounded-xl border-2 border-dashed px-6 py-8 text-center transition-colors", drag ? "border-brand-500 bg-brand-25" : "border-divider bg-inset")}
        >
          <UploadCloud className="size-6 text-brand-600" aria-hidden />
          <button type="button" onClick={() => input.current?.click()} className="mt-3 text-body-strong font-semibold text-brand-600 hover:underline" disabled={!!uploading}>
            Drop a file or click to upload
          </button>
          <p className="mt-1 text-caption text-tertiary">{ALLOWED_LABEL}</p>
          <input
            ref={input}
            type="file"
            accept={ACCEPT_ATTR}
            className="sr-only"
            tabIndex={-1}
            aria-label="Upload a file"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void send(f);
              e.target.value = "";
            }}
          />
        </div>
      )}
      {error && (
        <p role="alert" className="text-caption font-medium text-error">
          {error}
        </p>
      )}
      {uploading && (
        <div className="rounded-lg border border-divider p-3" aria-live="polite">
          <p className="flex justify-between text-body">
            <span className="truncate font-medium">{uploading.name}</span>
            <span className="text-tertiary">{fmtSize(uploading.size)}</span>
          </p>
          <ProgressBar value={uploading.pct} className="mt-2" label="Upload progress" />
        </div>
      )}
      {files.map((f, i) => (
        <div key={f.url} className="flex items-center gap-3 rounded-lg border border-divider p-3">
          <FileText className="size-5 text-brand-600" aria-hidden />
          <a href={f.url} target="_blank" rel="noopener" className="min-w-0 flex-1 truncate text-body font-medium text-strong hover:underline">
            {f.name}
          </a>
          <span className="text-caption text-tertiary">{fmtSize(f.size)}</span>
          {!disabled && (
            <button type="button" aria-label={`Remove ${f.name}`} onClick={() => onChange(files.filter((_, j) => j !== i))} className="flex size-8 items-center justify-center rounded-md text-tertiary hover:bg-error-bg hover:text-error">
              <Trash2 className="size-4" />
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
