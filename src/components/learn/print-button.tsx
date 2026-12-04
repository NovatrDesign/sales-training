"use client";

import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Opens the print dialog so the trainee can save the page as a PDF. */
export function PrintButton({ label = "Download PDF" }: { label?: string }) {
  return (
    <Button variant="secondary" icon={<Download className="size-4" aria-hidden />} onClick={() => window.print()} data-print-hide>
      {label}
    </Button>
  );
}
