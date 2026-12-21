import { ExternalLink, FolderOpen } from "lucide-react";
import { DRIVE_LABEL, driveEmbed, driveKind } from "@/lib/drive";

/**
 * A Google Drive link on an item. `main` shows it as the item's content, in the same 16:9 frame as
 * videos and PDFs; otherwise it's a card with the link under the item. Google shows the preview only
 * to people the file is shared with, so "Open in Google Drive" is always there too.
 */
export function DriveViewer({ url, title, main = false }: { url: string; title: string; main?: boolean }) {
  const kind = driveKind(url);
  const embed = driveEmbed(url);
  const open = (
    <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex h-[33px] shrink-0 items-center gap-2 rounded-md border border-input px-3 text-body font-semibold text-strong hover:bg-inset">
      <ExternalLink className="size-4" aria-hidden /> Open in Google Drive
    </a>
  );
  if (!main || !embed)
    return (
      <section className="flex flex-wrap items-center gap-3 rounded-xl border border-subtle bg-surface px-5 py-4" aria-label="Google Drive">
        <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
          <FolderOpen className="size-4" aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-body font-semibold text-primary">{DRIVE_LABEL[kind]}</span>
          <span className="block text-caption text-tertiary">Material for this item, kept on Google Drive.</span>
        </span>
        {open}
      </section>
    );
  return (
    <div className="flex flex-col overflow-hidden rounded-xl border border-subtle bg-surface">
      <div className="flex items-center gap-3 border-b border-divider px-3 py-2">
        <span className="min-w-0 flex-1 text-body text-secondary">{DRIVE_LABEL[kind]}. If it doesn&apos;t show, sign in to Google with your Novatr account.</span>
        {open}
      </div>
      <iframe src={embed} title={title} className="block aspect-video max-h-[max(16rem,calc(100dvh-29.5rem))] w-full bg-mutedbg" allow="autoplay; fullscreen" allowFullScreen />
    </div>
  );
}
