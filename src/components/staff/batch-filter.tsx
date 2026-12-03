"use client";

import { usePathname, useRouter } from "next/navigation";
import { Select } from "@/components/ui/form";

/** "All batches" filter; writes ?batch= so the view can be shared and survives reloads. */
export function BatchFilter({ batches, value }: { batches: { id: string; name: string }[]; value: string | null }) {
  const router = useRouter();
  const pathname = usePathname();
  return (
    <label className="flex items-center">
      <span className="sr-only">Filter by batch</span>
      <Select
        value={value ?? ""}
        onChange={(e) => router.push(e.target.value ? `${pathname}?batch=${e.target.value}` : pathname)}
        className="h-10 w-auto min-w-[160px]"
      >
        <option value="">All batches</option>
        {batches.map((b) => (
          <option key={b.id} value={b.id}>
            {b.name}
          </option>
        ))}
      </Select>
    </label>
  );
}
