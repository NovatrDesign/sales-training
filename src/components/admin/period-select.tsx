"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";
import { Select } from "@/components/ui/form";

/** Dashboard period switcher (PRD admin dashboard): This month, or an earlier month that had batches. */
export function PeriodSelect({ value, options }: { value: string; options: { value: string; label: string }[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, start] = useTransition();
  return (
    <label>
      <span className="sr-only">Period</span>
      <Select
        value={value}
        aria-busy={pending}
        disabled={!options.length}
        title={options.length ? undefined : "No earlier months with batches yet"}
        onChange={(e) => {
          const next = new URLSearchParams(params.toString());
          if (e.target.value) next.set("month", e.target.value);
          else next.delete("month");
          const q = next.toString();
          start(() => router.replace(q ? `${pathname}?${q}` : pathname, { scroll: false }));
        }}
        className="h-10 w-auto min-w-[150px]"
      >
        <option value="">This month</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </Select>
    </label>
  );
}
