"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Search } from "lucide-react";
import { Input, Select } from "@/components/ui/form";

/** Optional search plus dropdown filters that live in the URL (?q=&batch=&status=). */
export function ListFilters({ selects, searchLabel, extra }: { searchLabel?: string; selects: { key: string; label: string; options: { value: string; label: string }[] }[]; extra?: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [q, setQ] = useState(params.get("q") ?? "");

  const push = (key: string, value: string) => {
    const next = new URLSearchParams(params.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    const s = next.toString();
    router.replace(s ? `${pathname}?${s}` : pathname, { scroll: false });
  };

  useEffect(() => {
    const t = setTimeout(() => {
      if ((params.get("q") ?? "") !== q) push("q", q.trim());
    }, 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      {searchLabel && (
        <label className="w-full max-w-xs">
          <span className="sr-only">{searchLabel}</span>
          <Input prefixIcon={<Search className="size-4" aria-hidden />} value={q} onChange={(e) => setQ(e.target.value)} placeholder={searchLabel} type="search" />
        </label>
      )}
      <div className="flex flex-wrap gap-3">
        {selects.map((f) => (
          <label key={f.key}>
            <span className="sr-only">{f.label}</span>
            <Select value={params.get(f.key) ?? ""} onChange={(e) => push(f.key, e.target.value)} className="w-auto min-w-[150px]">
              <option value="">{f.label}</option>
              {f.options.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </Select>
          </label>
        ))}
        {extra}
      </div>
    </div>
  );
}
