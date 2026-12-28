import { z } from "zod";
import { BODY_MAX, LABEL_MAX, safeLink, TITLE_MAX } from "./announcements";

/* What the server accepts. Kept apart from announcements.ts so the browser doesn't load zod. */

const isDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().startsWith(v);
const ymd = z.string().refine(isDate, "Pick a valid date.");

export const announcementInput = z
  .object({
    title: z.string().trim().min(1, "Add a title.").max(TITLE_MAX, `Keep the title under ${TITLE_MAX} characters.`),
    body: z.string().trim().min(1, "Write a message.").max(BODY_MAX, `Keep the message under ${BODY_MAX} characters.`),
    linkUrl: z.string().trim().max(1000).default(""),
    linkLabel: z.string().trim().max(LABEL_MAX, `Keep the button text under ${LABEL_MAX} characters.`).default(""),
    important: z.boolean(),
    email: z.boolean(),
    everyone: z.boolean(),
    batchIds: z.array(z.string().uuid()).max(500),
    showOn: ymd,
    endsOn: ymd.nullable(),
  })
  .superRefine((d, ctx) => {
    const fail = (path: string, message: string) => ctx.addIssue({ code: "custom", path: [path], message });
    if (!d.everyone && !d.batchIds.length) fail("batchIds", "Choose who sees it.");
    if (d.linkUrl && !safeLink(d.linkUrl)) fail("linkUrl", "Paste a full web link, starting with https://");
    if (d.endsOn && d.endsOn < d.showOn) fail("endsOn", "The last day can't be before the first.");
  });
export type AnnouncementInput = z.input<typeof announcementInput>;
