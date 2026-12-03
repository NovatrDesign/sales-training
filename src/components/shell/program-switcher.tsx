"use client";

import { Check, ChevronDown } from "lucide-react";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { usePopover } from "@/components/ui/use-popover";
import { cn } from "@/lib/cn";
import { switchProgram } from "@/server/actions/shell";

export type SwitcherOption = { enrolmentId: string; programName: string; batchName: string; selfPaced: boolean };

/** Trainee scope switcher: program plus batch pill (Handoff §3; decision Q2). */
export function ProgramSwitcher({ options, activeId }: { options: SwitcherOption[]; activeId: string | null }) {
  const { open, setOpen, ref } = usePopover();
  const [pending, start] = useTransition();
  const router = useRouter();
  const active = options.find((o) => o.enrolmentId === activeId) ?? options[0];
  if (!active) return null;
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Program: ${active.programName}, ${active.batchName}. Switch program`}
        className={cn("flex max-w-full items-center gap-2 rounded-lg border border-divider bg-surface py-1.5 pl-3.5 pr-2.5 hover:bg-inset", pending && "opacity-60")}
      >
        <span className="truncate text-body font-semibold text-strong max-sm:max-w-[120px]">{active.programName}</span>
        <span className="truncate rounded-full bg-brand-500 px-2.5 py-0.5 text-caption font-semibold text-white max-md:hidden">{active.selfPaced ? "Self paced" : active.batchName}</span>
        <ChevronDown className="size-4 shrink-0 text-secondary" aria-hidden />
      </button>
      {open && (
        <ul role="listbox" aria-label="Your programs" className="absolute left-0 top-12 z-50 w-[320px] rounded-lg border border-subtle bg-surface p-1.5 shadow-lg">
          {options.map((o) => {
            const sel = o.enrolmentId === active.enrolmentId;
            return (
              <li key={o.enrolmentId} role="option" aria-selected={sel}>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    if (!sel) start(async () => { await switchProgram(o.enrolmentId); router.push("/learn"); router.refresh(); });
                  }}
                  className={cn("flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-left hover:bg-inset", sel && "bg-brand-50")}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-body font-semibold text-strong">{o.programName}</span>
                    <span className="block text-caption text-muted">{o.selfPaced ? "Self paced" : o.batchName}</span>
                  </span>
                  {sel && <Check className="size-4 text-brand-600" aria-hidden />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
