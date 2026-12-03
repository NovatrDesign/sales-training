import type { LucideIcon } from "lucide-react";

export type NavItem = { label: string; href: string; icon: LucideIcon; badge?: number; tourId?: string; exact?: boolean };
export type NavGroup = { label?: string; items: NavItem[] };
