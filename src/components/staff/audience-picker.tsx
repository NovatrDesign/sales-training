"use client";

import { useState } from "react";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/form";
import { RadioCard } from "./radio-card";

/** With more departments than this, a search box shows above the list. */
const SEARCH_FROM = 8;

/** Who a program is for: one department, or everyone. "" means nothing is picked yet. */
export function AudiencePicker({ departments, value, onChange }: { departments: { id: string; name: string }[]; value: string; onChange: (id: string) => void }) {
  const [query, setQuery] = useState("");
  const searchable = departments.length >= SEARCH_FROM;
  const q = query.trim().toLowerCase();
  // the picked one always shows, so a search never hides the current choice
  const shown = q ? departments.filter((d) => d.id === value || d.name.toLowerCase().includes(q)) : departments;
  const matches = q ? departments.filter((d) => d.name.toLowerCase().includes(q)).length : departments.length;
  return (
    <div className="flex flex-col gap-3">
      {searchable && (
        <div className="sm:max-w-[340px]">
          <Input
            type="search"
            prefixIcon={<Search className="size-4" aria-hidden />}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && e.preventDefault()} // don't submit the form
            placeholder="Search departments"
            aria-label="Search departments"
          />
        </div>
      )}
      <div role="radiogroup" aria-labelledby="audience" className={searchable ? "-m-1 max-h-[340px] overflow-y-auto p-1" : undefined}>
        <div className="grid gap-3 sm:grid-cols-2">
          <RadioCard name="audience" checked={value === "all"} onChange={() => onChange("all")} title="All employees" body="Made for everyone in the company" />
          {shown.map((d) => (
            <RadioCard key={d.id} name="audience" checked={value === d.id} onChange={() => onChange(d.id)} title={/department/i.test(d.name) ? d.name : `${d.name} department`} body={`Made for ${d.name} trainees`} />
          ))}
        </div>
      </div>
      <p className="text-caption text-tertiary" role="status">
        {q && !matches ? `No department matches “${query.trim()}”.` : !value ? "Nothing picked yet." : ""}
      </p>
    </div>
  );
}
