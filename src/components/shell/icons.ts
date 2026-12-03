import {
  BookOpen,
  ChartLine,
  ClipboardCheck,
  FileBarChart,
  FolderKanban,
  Home,
  LayoutGrid,
  MessageSquare,
  ScrollText,
  Settings,
  ShieldCheck,
  User,
  Users,
  Building2,
  type LucideIcon,
} from "lucide-react";

/** Icons are passed from server layouts by name so nav config stays serialisable. */
const ICONS: Record<string, LucideIcon> = {
  home: Home,
  chart: ChartLine,
  book: BookOpen,
  message: MessageSquare,
  user: User,
  users: Users,
  review: ClipboardCheck,
  batches: LayoutGrid,
  programs: FolderKanban,
  reports: FileBarChart,
  settings: Settings,
  departments: Building2,
  roles: ShieldCheck,
  audit: ScrollText,
};
export const iconFor = (name: string) => ICONS[name] ?? Home;
