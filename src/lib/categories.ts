import { BookOpen, Briefcase, CircleHelp, FileText, MessageSquare, Presentation, Users, Video, type LucideIcon } from "lucide-react";

/** Content categories (Handoff §2.3). Colours are CSS vars --cat-<key>-bg / -fg. */
export type Category = "lecture" | "assignment" | "assessment" | "qa" | "activity" | "floor";
export type ActivityType = "lecture" | "reading" | "assignment" | "assessment" | "qa" | "activity" | "floor";

export const CATEGORY: Record<Category, { label: string; icon: LucideIcon }> = {
  lecture: { label: "Lecture", icon: Video },
  assignment: { label: "Assignment", icon: FileText },
  assessment: { label: "Assessment", icon: CircleHelp },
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

/**
 * The icon for one item, by what it holds: a video, slides, a PDF or a reading for lectures;
 * otherwise its category's icon.
 */
export function iconOf(a: { type: ActivityType; youtubeId?: string | null; jwMediaId?: string | null; config?: { format?: string; fileUrl?: string } | null }): LucideIcon {
  if (a.type !== "lecture" && a.type !== "reading") return CATEGORY[categoryOf(a.type)].icon;
  if (a.youtubeId || a.jwMediaId) return Video;
  const format = a.config?.format ?? (a.config?.fileUrl ? (/\.pptx?($|\?)/i.test(a.config.fileUrl) ? "slides" : "pdf") : undefined);
  if (format === "slides") return Presentation;
  if (format === "pdf") return FileText;
  if (a.type === "reading") return BookOpen;
  return Video;
}
