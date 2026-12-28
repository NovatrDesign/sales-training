import { z } from "zod";
import { RESOURCE_AUDIENCES, RESOURCE_BODY_MAX, RESOURCE_CATEGORIES, RESOURCE_TITLE_MAX, webLink } from "./resources";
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
    category: z.enum(RESOURCE_CATEGORIES),
    source: z.enum(["file", "link"]),
    fileUrl: z.string().max(500),
    fileName: z.string().trim().max(255),
    linkUrl: z.string().trim().max(1000),
    audience: z.enum(RESOURCE_AUDIENCES),
    batchIds: z.array(z.string().uuid()).max(500),
  })
  .superRefine((d, ctx) => {
    const fail = (path: string, message: string) => ctx.addIssue({ code: "custom", path: [path], message });
    if (d.source === "file" && !d.fileUrl) fail("fileUrl", "Upload a file.");
    else if (d.source === "file" && !contentFile(d.fileUrl)) fail("fileUrl", "Upload the file again.");
    if (d.source === "link" && !webLink(d.linkUrl)) fail("linkUrl", "Paste a full web link, starting with https://");
    if (d.audience === "batches" && !d.batchIds.length) fail("batchIds", "Choose at least one batch.");
  });
export type ResourceInput = z.input<typeof resourceInput>;
