import { CircleHelp, FileText, MessageSquare, Users, Video, Briefcase, type LucideIcon } from "lucide-react";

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
