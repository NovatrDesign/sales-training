import { Check } from "lucide-react";
import { Fragment } from "react";
import { cn } from "@/lib/cn";

const STEPS = ["Details", "Structure", "Content", "Submit"] as const;

/** New-program progress (Figma 1268:3015). `current` is 1-based; earlier steps show as done. */
export function ProgramSteps({ current, publish = false }: { current: 1 | 2 | 3 | 4; publish?: boolean }) {
  return (
    <ol aria-label="Program setup" className="flex flex-wrap items-center gap-x-3 gap-y-2">
      {STEPS.map((step, i) => {
        const label = publish && step === "Submit" ? "Publish" : step;
        const n = i + 1;
        const done = n < current;
        const on = n === current;
        return (
          <Fragment key={label}>
            {i > 0 && <li aria-hidden className={cn("hidden h-0.5 w-12 rounded-full sm:block", done || on ? "bg-success" : "bg-mutedbg")} />}
            <li aria-current={on ? "step" : undefined} className="flex items-center gap-2.5">
              <span
                className={cn(
                  "inline-flex size-6 items-center justify-center rounded-full text-caption font-semibold",
                  done ? "bg-success text-white" : on ? "bg-brand-600 text-white" : "bg-mutedbg text-tertiary",
                )}
              >
                {done ? <Check className="size-3.5" aria-label="Done" /> : n}
              </span>
              <span className={cn("text-body", on ? "font-semibold text-primary" : "font-medium text-tertiary")}>{label}</span>
            </li>
          </Fragment>
        );
      })}
    </ol>
  );
}
