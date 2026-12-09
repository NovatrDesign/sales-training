import { BookOpen, Briefcase, ClipboardCheck, ClipboardList, FileText, ListChecks, MessageSquare, Presentation, Users, Video, type LucideIcon } from "lucide-react";

/** Content categories (Handoff §2.3). Colours are CSS vars --cat-<key>-bg / -fg. */
export type Category = "lecture" | "assignment" | "assessment" | "qa" | "activity" | "floor";
export type ActivityType = "lecture" | "reading" | "assignment" | "assessment" | "qa" | "activity" | "floor";

export const CATEGORY: Record<Category, { label: string; icon: LucideIcon }> = {
  lecture: { label: "Lecture", icon: Video },
  assignment: { label: "Assignment", icon: ClipboardList },
  assessment: { label: "Assessment", icon: ClipboardCheck },
  qa: { label: "Q&A", icon: MessageSquare },
  activity: { label: "Activity", icon: Users },
  floor: { label: "Floor readiness", icon: Briefcase },
};

export const CATEGORY_ORDER: Category[] = ["lecture", "assignment", "assessment", "qa", "activity", "floor"];

export function categoryOf(type: ActivityType): Category {
  return type === "reading" ? "lecture" : type;
}

export const TYPE_LABEL: Record<ActivityType, string> = {
  lecture: "Lecture",
  reading: "Reading",
  assignment: "Assignment",
  assessment: "Assessment",
  qa: "Q&A",
  activity: "Activity",
  floor: "Floor readiness",
};

type ItemLike = { type: ActivityType; youtubeId?: string | null; jwMediaId?: string | null; config?: { format?: string; fileUrl?: string; assessmentKind?: string } | null };

/** What an item holds: a video, slides, a PDF or a reading for lectures; otherwise its category. */
export type IconKey = "video" | "slides" | "pdf" | "reading" | "quiz" | Category;

export const ITEM_ICON: Record<IconKey, LucideIcon> = {
  video: Video,
  slides: Presentation,
  pdf: FileText,
  reading: BookOpen,
  quiz: ListChecks,
  ...Object.fromEntries(Object.entries(CATEGORY).map(([k, v]) => [k, v.icon])),
} as Record<IconKey, LucideIcon>;

export function iconKeyOf(a: ItemLike): IconKey {
  if (a.type === "assessment") return a.config?.assessmentKind === "assessment" ? "assessment" : "quiz";
  if (a.type !== "lecture" && a.type !== "reading") return categoryOf(a.type);
  if (a.youtubeId || a.jwMediaId) return "video";
  const format = a.config?.format ?? (a.config?.fileUrl ? (/\.pptx?($|\?)/i.test(a.config.fileUrl) ? "slides" : "pdf") : undefined);
  if (format === "slides") return "slides";
  if (format === "pdf") return "pdf";
  return a.type === "reading" ? "reading" : "video";
}

/** The icon for one item, by what it holds (see iconKeyOf). */
export const iconOf = (a: ItemLike): LucideIcon => ITEM_ICON[iconKeyOf(a)];

/** A short name for what an item holds: YouTube, JW Player, PDF, Slides or Reading; Quiz or Assessment. */
export function materialOf(a: ItemLike): string | null {
  if (a.type === "assessment") return a.config?.assessmentKind === "assessment" ? "Assessment" : "Quiz";
  if (a.type !== "lecture" && a.type !== "reading") return null;
  if (a.youtubeId) return "YouTube";
  if (a.jwMediaId) return "JW Player";
  const k = iconKeyOf(a);
  return k === "slides" ? "Slides" : k === "pdf" ? "PDF" : k === "reading" ? "Reading" : null;
}
