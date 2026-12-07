"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Toggle } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { TRAINER_PERMISSIONS, type PermissionMap } from "@/lib/permissions";
import { saveTrainerPermissions } from "@/server/actions/settings";

type Fixed = { label: string; allowed: boolean; note?: string; group: string };

/** Edit role (PRD 4, Admin › Users and roles): grouped switches for the trainer role; fixed lines shown as Yes/No. */
export function TrainerPermissionsForm({ values, fixed }: { values: PermissionMap; fixed: Fixed[] }) {
  const [v, setV] = useState(values);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const { toast } = useToast();
  const dirty = TRAINER_PERMISSIONS.some((p) => v[p.key] !== values[p.key]);
  const groups = [...new Set([...TRAINER_PERMISSIONS.map((p) => p.group as string), ...fixed.map((f) => f.group)])];

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await saveTrainerPermissions(v);
          if (!r.ok) return setError(r.error);
          setError(null);
          toast({ tone: "success", message: "Trainer permissions saved. They apply straight away." });
          router.refresh();
        });
      }}
      className="flex flex-col gap-6"
    >
      {groups.map((g) => (
        <section key={g}>
          <h3 className="mb-2 text-micro font-semibold uppercase tracking-wide text-muted">{g}</h3>
          <ul className="divide-y divide-subtle rounded-lg border border-subtle">
            {fixed
              .filter((f) => f.group === g)
              .map((f) => (
                <li key={f.label} className="flex items-center justify-between gap-4 px-4 py-3">
                  <span>
                    <span className="block text-body text-primary">{f.label}</span>
                    {f.note && <span className="block text-caption text-tertiary">{f.note}</span>}
                  </span>
                  <span className={f.allowed ? "text-caption font-semibold text-success" : "text-caption font-semibold text-muted"}>{f.allowed ? "Always" : "Never"}</span>
                </li>
              ))}
            {TRAINER_PERMISSIONS.filter((p) => p.group === g).map((p) => {
              const locked = "locked" in p && p.locked;
              return (
                <li key={p.key} className="flex items-center justify-between gap-4 px-4 py-3">
                  <span>
                    <span className="block text-body text-primary">{p.label}</span>
                    {"note" in p && p.note && <span className="block text-caption text-tertiary">{p.note}</span>}
                  </span>
                  <span className="pr-5">
                    <Toggle label={p.label} checked={v[p.key]} locked={locked} onChange={(on) => setV({ ...v, [p.key]: on })} />
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      {error && (
        <p role="alert" className="text-body font-medium text-error">
          {error}
        </p>
      )}
      <div className="flex items-center justify-end gap-3">
        {dirty && (
          <Button type="button" variant="secondary" onClick={() => setV(values)} disabled={pending}>
            Undo changes
          </Button>
        )}
        <Button type="submit" loading={pending} disabled={!dirty}>
          Save permissions
        </Button>
      </div>
    </form>
  );
}
