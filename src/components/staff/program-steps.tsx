import { Check } from "lucide-react";
import Link from "next/link";
import { Fragment } from "react";
import { cn } from "@/lib/cn";

const STEPS = ["Details", "Structure", "Content", "Submit"] as const;

/**
 * New-program progress (Figma 1268:3015). `at` is the step you're on (1-based); `done` is how many
 * steps are finished. With a `programId` each step links to where you do it: Details to the
 * details form, Structure and Content to the curriculum, Submit to the full preview.
 */
export function ProgramSteps({ at, done, publish = false, programId }: { at: 1 | 2 | 3 | 4; done: 0 | 1 | 2 | 3 | 4; publish?: boolean; programId?: string }) {
  const hrefs = programId ? [`/train/programs/${programId}/details`, `/train/programs/${programId}`, `/train/programs/${programId}`, `/train/programs/${programId}/preview`] : [];
  return (
    <ol aria-label="Program setup" className="flex flex-wrap items-center gap-x-3 gap-y-2">
      {STEPS.map((step, i) => {
        const label = publish && step === "Submit" ? "Publish" : step;
        const n = i + 1;
        const ok = n <= done;
        const on = n === at;
        const inner = (
          <>
            <span
              className={cn(
                "inline-flex size-6 items-center justify-center rounded-full text-caption font-semibold",
                ok ? "bg-success text-white" : on ? "bg-brand-600 text-white" : "bg-mutedbg text-tertiary",
              )}
            >
              {ok ? <Check className="size-3.5" aria-label="Done" /> : n}
            </span>
            <span className={cn("text-body", on ? "font-semibold text-primary" : "font-medium text-tertiary")}>{label}</span>
          </>
        );
        const href = hrefs[i];
        return (
          <Fragment key={label}>
            {i > 0 && <li aria-hidden className={cn("hidden h-0.5 w-12 rounded-full sm:block", n - 1 <= done ? "bg-success" : "bg-mutedbg")} />}
            <li aria-current={on ? "step" : undefined}>
              {href && !on ? (
                <Link href={href} className="group flex items-center gap-2.5 rounded-md hover:[&>span:last-child]:text-brand-600 hover:[&>span:last-child]:underline">
                  {inner}
                </Link>
              ) : (
                <span className="flex items-center gap-2.5">{inner}</span>
              )}
            </li>
          </Fragment>
        );
      })}
    </ol>
  );
}

/** How many setup steps are finished. Content only counts once you've moved on to the preview. */
export function stepsDone({ submitted, items, blocked, onPreview }: { submitted: boolean; items: number; blocked: boolean; onPreview: boolean }): 1 | 2 | 3 | 4 {
  if (submitted) return 4;
  if (!items) return 1;
  return onPreview && !blocked ? 3 : 2;
}
