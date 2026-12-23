import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/** Plain data table for dashboard cards; scrolls sideways on narrow screens instead of squashing. */
export function Table({ head, children, className }: { head: ReactNode[]; children: ReactNode; className?: string }) {
  return (
    <div className={cn("-mx-6 overflow-x-auto", className)}>
      <table className="w-full min-w-[520px] border-collapse text-left text-body">
        <thead>
          <tr className="border-y border-subtle bg-inset text-caption font-semibold text-muted">
            {head.map((h, i) => (
              <th key={i} scope="col" className="px-3 py-2.5 font-semibold first:pl-6 last:pr-6">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-subtle">{children}</tbody>
      </table>
    </div>
  );
}

export function Td({ children, className }: { children: ReactNode; className?: string }) {
  return <td className={cn("px-3 py-3 align-middle text-secondary first:pl-6 last:pr-6", className)}>{children}</td>;
}
