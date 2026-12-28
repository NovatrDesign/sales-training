import {
  BookOpen,
  Books,
  Buildings,
  ChartLine,
  ChartBar,
  ChatCircleText,
  ClipboardText,
  FolderSimple,
  Gear,
  House,
  Megaphone,
  NotePencil,
  Scroll,
  ShieldCheck,
  SquaresFour,
  Star,
  User,
  Users,
  type Icon,
} from "@phosphor-icons/react";

/**
 * Sidebar icons, passed from server layouts by name so nav config stays serialisable. Phosphor
 * has an outline and a filled version of each: the open page shows the filled one.
 */
const ICONS: Record<string, Icon> = {
  home: House,
  chart: ChartLine,
  book: BookOpen,
  message: ChatCircleText,
  notes: NotePencil,
  library: Books,
  announcements: Megaphone,
  user: User,
  users: Users,
  review: ClipboardText,
  batches: SquaresFour,
  programs: FolderSimple,
  reports: ChartBar,
  settings: Gear,
  departments: Buildings,
  roles: ShieldCheck,
  audit: Scroll,
  ratings: Star,
};
export const iconFor = (name: string) => ICONS[name] ?? House;
