"use client";

import Link from "next/link";
import { useState } from "react";
import { Bookmark, Download, Search } from "lucide-react";
import { KindIcon } from "@/components/library/kind-icon";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { KIND_LABEL, RESOURCE_CATEGORIES, searchResources } from "@/lib/resources";
import { saveForLater } from "@/server/actions/resources";
import type { LibraryItem } from "@/server/resources";

const ALL = "All";
const SAVED = "Saved";

/** What trainees see: search, categories and their own bookmarks. */
export function Library({ items }: { items: LibraryItem[] }) {
  const [q, setQ] = useState("");
  const [tab, setTab] = useState<string>(ALL);
  const [saved, setSaved] = useState<ReadonlySet<string>>(() => new Set(items.filter((r) => r.saved).map((r) => r.id)));
  const { toast } = useToast();
  const tabs = [ALL, ...RESOURCE_CATEGORIES.filter((c) => items.some((r) => r.category === c)), SAVED];
  const inTab = items.filter((r) => tab === ALL || (tab === SAVED ? saved.has(r.id) : r.category === tab));
  const found = searchResources(inTab, q);

  const mark = (id: string, on: boolean) => {
    const put = (v: boolean) =>
      setSaved((x) => {
        const n = new Set(x);
        if (v) n.add(id);
        else n.delete(id);
        return n;
      });
    put(on);
    const failed = () => {
      put(!on);
      toast({ tone: "error", message: "That couldn't be saved. Try again." });
    };
    saveForLater(id, on).then((r) => !r.ok && failed(), failed);
  };

  return (
    <>
      <div className="flex flex-col gap-3">
        <div className="max-w-[420px]">
          <Input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search the library" aria-label="Search the library" prefixIcon={<Search aria-hidden />} />
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Category">
          {tabs.map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={tab === t}
              onClick={() => setTab(t)}
              className={cn("rounded-full border px-3 py-1 text-body font-semibold", tab === t ? "border-brand-500 bg-brand-25 text-brand-600" : "border-input text-strong hover:bg-inset")}
            >
              {t}
            </button>
          ))}
        </div>
      </div>
      <p className="-my-2 text-caption text-tertiary" aria-live="polite">
        {found.length ? `${found.length} ${found.length === 1 ? "item" : "items"}` : ""}
      </p>
      {found.length === 0 ? (
        <p className="rounded-xl border border-subtle bg-surface p-6 text-body text-secondary">{tab === SAVED && !q.trim() ? "Nothing saved yet. Press the bookmark on something to keep it here." : "Nothing matches your search."}</p>
      ) : (
        <ul className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(min(100%,300px),1fr))]">
          {found.map((r) => {
            const on = saved.has(r.id);
            return (
              <li key={r.id} className="flex flex-col gap-4 rounded-xl border border-subtle bg-surface p-5">
                <div className="flex items-start gap-3">
                  <KindIcon kind={r.kind} />
                  <div className="min-w-0 flex-1">
                    <h2 className="text-body-strong font-semibold text-primary [overflow-wrap:anywhere]">{r.title}</h2>
                    {r.description && <p className="mt-0.5 text-body text-secondary [overflow-wrap:anywhere]">{r.description}</p>}
                  </div>
                  <button type="button" aria-pressed={on} aria-label={`Save ${r.title}`} onClick={() => mark(r.id, !on)} className={cn("-mr-1.5 -mt-1 rounded-md p-1.5 hover:bg-inset", on ? "text-brand-600" : "text-tertiary")}>
                    <Bookmark className={cn("size-[18px]", on && "fill-current")} aria-hidden />
                  </button>
                </div>
                <div className="mt-auto flex flex-wrap items-center gap-2">
                  <span className="min-w-0 flex-1 text-caption text-tertiary">
                    {KIND_LABEL[r.kind]} · Updated {r.updated}
                  </span>
                  {r.isNew && <Badge tone="success">New</Badge>}
                  {r.download && (
                    <a href={`/api/resources/${r.id}`} className={buttonClass("tertiary", "sm", "px-2")} aria-label={`Download ${r.title}`} title="Download">
                      <Download className="size-4" aria-hidden />
                    </a>
                  )}
                  <Link href={`/learn/resources/${r.id}`} prefetch={false} className={buttonClass("secondary", "sm")} aria-label={`Open ${r.title}`}>
                    Open
                  </Link>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
