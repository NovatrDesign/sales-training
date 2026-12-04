"use client";

import { useEffect, useState } from "react";
import { Toggle } from "@/components/ui/form";

/** "Show only mistakes" on an assessment result: hides the questions answered correctly. */
export function ShowMistakes() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    document.querySelectorAll<HTMLElement>('#question-list > li[data-correct="yes"]').forEach((li) => (li.hidden = on));
  }, [on]);
  return (
    <span className="flex items-center gap-2 text-body font-medium text-secondary" data-print-hide>
      Show only mistakes
      <Toggle checked={on} onChange={setOn} label="Show only mistakes" />
    </span>
  );
}
