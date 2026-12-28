import { z } from "zod";
import { CATEGORY_MAX, categoryAllowed, needsDownload, RESOURCE_AUDIENCES, RESOURCE_BODY_MAX, RESOURCE_TITLE_MAX, resourceView, webLink } from "./resources";
import { parseFilePath } from "./uploads";

/* What the server accepts. Kept apart from resources.ts so the browser doesn't load zod. */

const contentFile = (url: string) => {
  const m = /^\/api\/files\/(?:local\/)?(.+)$/.exec(url);
  return m ? parseFilePath(m[1]!)?.kind === "content" : false;
};

export const resourceInput = z
  .object({
    title: z.string().trim().min(1, "Add a name.").max(RESOURCE_TITLE_MAX, `Keep the name under ${RESOURCE_TITLE_MAX} characters.`),
    description: z.string().trim().max(RESOURCE_BODY_MAX, `Keep the description under ${RESOURCE_BODY_MAX} characters.`),
    category: z.string().trim().max(CATEGORY_MAX, `Keep the category under ${CATEGORY_MAX} characters.`).refine(categoryAllowed, "Trainees already have a tab with that name. Pick another."),
    source: z.enum(["file", "link"]),
    fileUrl: z.string().max(500),
    fileName: z.string().trim().max(255),
    linkUrl: z.string().trim().max(1000),
    audience: z.enum(RESOURCE_AUDIENCES),
    allowDownload: z.boolean(),
    batchIds: z.array(z.string().uuid()).max(500),
  })
  .superRefine((d, ctx) => {
    const fail = (path: string, message: string) => ctx.addIssue({ code: "custom", path: [path], message });
    if (d.source === "file" && !d.fileUrl) fail("fileUrl", "Upload a file.");
    else if (d.source === "file" && !contentFile(d.fileUrl)) fail("fileUrl", "Upload the file again.");
    else if (d.source === "file" && needsDownload(d.fileUrl) && !d.allowDownload) fail("fileUrl", "Word, PowerPoint and Excel files can't be shown without a download option. Save it as a PDF and upload that, or turn on “Allow download”.");
    if (d.source === "link" && !webLink(d.linkUrl)) fail("linkUrl", "Paste a full web link, starting with https://");
    else if (d.source === "link" && resourceView({ fileUrl: null, linkUrl: d.linkUrl }) === "website") fail("linkUrl", "Only Google Drive and YouTube links can be shown inside the portal.");
    if (d.audience === "batches" && !d.batchIds.length) fail("batchIds", "Choose at least one batch.");
  });
export type ResourceInput = z.input<typeof resourceInput>;
