import { after } from "next/server";
import { Download, ExternalLink, FileWarning } from "lucide-react";
import { ImageViewer } from "@/components/library/image-viewer";
import { DocumentViewer } from "@/components/learn/items/document-viewer";
import { OfficeViewer } from "@/components/learn/items/office-viewer";
import { buttonClass } from "@/components/ui/button";
import { Card, EmptyState, PageHeader } from "@/components/ui/card";
import { DRIVE_LABEL, driveEmbed, driveKind, driveLink } from "@/lib/drive";
import { KIND_LABEL, resourceKind, resourceView, youtubeVideo } from "@/lib/resources";
import { formatRelative } from "@/lib/time";
import { officeViewerFor } from "@/server/file-links";
import { mayDownload, recordOpen, type openable } from "@/server/resources";

type Resource = NonNullable<Awaited<ReturnType<typeof openable>>>;
const FRAME = "block aspect-video max-h-[max(16rem,calc(100dvh-18rem))] w-full rounded-xl border border-subtle bg-mutedbg";

/** One thing from the library, shown inside the portal. */
export async function ResourcePage({ r, user, back }: { r: Resource; user: { id: string; role: string }; back: string }) {
  after(() => recordOpen(user.id, r.id).catch((e) => console.error("[resources] open", e)));
  const download = mayDownload(user, r);
  return (
    <>
      <PageHeader
        title={r.title}
        breadcrumb={[{ label: "Resource library", href: back }]}
        subtitle={[r.category, KIND_LABEL[resourceKind(r)], `Updated ${formatRelative(r.contentAt)}`].join(" · ")}
        actions={
          download && (
            <a href={`/api/resources/${r.id}`} className={buttonClass("secondary")}>
              <Download className="size-4" aria-hidden /> Download
            </a>
          )
        }
      />
      {r.description && <p className="-mt-2 max-w-[720px] whitespace-pre-wrap text-body text-secondary [overflow-wrap:anywhere]">{r.description}</p>}
      <Viewer r={r} download={download} />
    </>
  );
}

async function Viewer({ r, download }: { r: Resource; download: boolean }) {
  const view = resourceView(r);
  if (view === "pdf") return <DocumentViewer preview activityId="" fileUrl={r.fileUrl!} pages={0} outline={[]} startPage={1} title={r.title} viewOnly={!download} />;
  if (view === "image") return <ImageViewer fileUrl={r.fileUrl!} title={r.title} viewOnly={!download} />;
  if (view === "office")
    return download ? (
      <OfficeViewer src={await officeViewerFor(r.fileUrl!)} fileUrl={r.fileUrl!} title={r.title} />
    ) : (
      <Card>
        <EmptyState icon={FileWarning} title="This file can't be shown yet" body="It needs to be added again as a PDF. Tell your trainer, and they can replace it." />
      </Card>
    );
  if (view === "drive") {
    const url = driveLink(r.linkUrl!)!;
    return (
      <div className="flex flex-col gap-2">
        <iframe src={driveEmbed(url)!} title={r.title} className={FRAME} allow="autoplay; fullscreen" allowFullScreen />
        <p className="text-caption text-tertiary">{DRIVE_LABEL[driveKind(url)]}. If it doesn&apos;t show, sign in to Google with your Novatr account.</p>
      </div>
    );
  }
  if (view === "youtube") return <iframe src={`https://www.youtube-nocookie.com/embed/${youtubeVideo(r.linkUrl!)}?rel=0`} title={r.title} className={FRAME} allow="autoplay; encrypted-media; fullscreen; picture-in-picture" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen />;
  return (
    <Card>
      <EmptyState
        icon={ExternalLink}
        title="This is on another website"
        body="That site can't be shown inside the portal."
        action={
          <a href={r.linkUrl!} target="_blank" rel="noopener noreferrer" className={buttonClass("secondary")}>
            Open the website
          </a>
        }
      />
    </Card>
  );
}
