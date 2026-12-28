import { FileSpreadsheet, FileText, Image as ImageIcon, Link2, Presentation, type LucideIcon } from "lucide-react";
import type { ResourceKind } from "@/lib/resources";

const ICONS: Record<ResourceKind, LucideIcon> = { pdf: FileText, word: FileText, slides: Presentation, sheet: FileSpreadsheet, image: ImageIcon, link: Link2 };

export function KindIcon({ kind }: { kind: ResourceKind }) {
  const Icon = ICONS[kind];
  return (
    <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
      <Icon className="size-[18px]" aria-hidden />
    </span>
  );
}
