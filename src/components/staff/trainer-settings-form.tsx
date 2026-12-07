"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Select, Toggle } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { updateTrainerSettings } from "@/server/actions/trainer-account";

type Pref = { event: string; label: string; body: string; emailOnly: boolean; inApp: boolean; email: boolean };

/** Settings (Figma 1244:7705). */
export function TrainerSettingsForm({ prefs: initialPrefs, defaultPassMark, companyPassMark, reply }: { prefs: Pref[]; defaultPassMark: number | null; companyPassMark: number; reply: string }) {
  const router = useRouter();
  const { toast } = useToast();
  const [prefs, setPrefs] = useState(initialPrefs);
  const [pass, setPass] = useState<number | null>(defaultPassMark);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const setPref = (event: string, k: "inApp" | "email", on: boolean) => setPrefs((ps) => ps.map((p) => (p.event === event ? { ...p, [k]: on } : p)));

  const save = () => {
    setError(null);
    start(async () => {
      const res = await updateTrainerSettings({ prefs: prefs.map(({ event, inApp, email }) => ({ event, inApp, email })), defaultPassMark: pass });
      if (!res.ok) return setError(res.error);
      toast({ tone: "success", message: "Settings saved." });
      router.refresh();
    });
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
      className="flex flex-col gap-[26px]"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-[26px] font-bold leading-[1.2] text-primary">Settings</h1>
          <p className="mt-2 text-body-strong font-normal text-muted">Your preferences as a trainer.</p>
        </div>
        <Button type="submit" loading={pending}>
          Save changes
        </Button>
      </div>
      {error && (
        <p role="alert" className="rounded-md border border-[#fda29b] bg-[#fef3f2] px-4 py-3 text-body font-medium text-error">
          {error}
        </p>
      )}
      <div className="grid gap-[26px] lg:grid-cols-[minmax(0,1fr)_380px]">
        <Card title="Notifications" titleId="notifications">
          <div className="-mx-6 overflow-x-auto">
            <table className="w-full min-w-[480px] text-left text-body">
              <thead>
                <tr className="border-y border-subtle bg-inset text-caption font-semibold text-muted">
                  <th className="px-6 py-2.5">When</th>
                  <th className="w-24 px-3 py-2.5 text-center">In app</th>
                  <th className="w-24 px-6 py-2.5 text-center">Email</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-subtle">
                {prefs.map((p) => (
                  <tr key={p.event}>
                    <td className="px-6 py-3.5">
                      <span className="block font-semibold text-primary">{p.label}</span>
                      <span className="block text-caption text-tertiary">{p.body}</span>
                    </td>
                    <td className="px-3 py-3.5 text-center">
                      {p.emailOnly ? <span className="text-caption text-muted">Email only</span> : <Toggle checked={p.inApp} onChange={(on) => setPref(p.event, "inApp", on)} label={`${p.label}: in app`} />}
                    </td>
                    <td className="px-6 py-3.5 text-center">
                      <Toggle checked={p.email} onChange={(on) => setPref(p.event, "email", on)} label={`${p.label}: email`} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
        <Card title="Defaults" titleId="defaults" className="self-start">
          <div className="flex flex-col gap-5">
            <Field label="Default pass mark" hint="Suggested when you create a program. Each program keeps its own.">
              {(f) => (
                <Select {...f} value={pass ?? ""} onChange={(e) => setPass(e.target.value ? Number(e.target.value) : null)}>
                  <option value="">Company default ({companyPassMark}%)</option>
                  {[50, 55, 60, 65, 70, 75, 80, 85, 90].map((n) => (
                    <option key={n} value={n}>
                      {n}%
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <div>
              <p className="text-body font-medium text-body">Query reply time</p>
              <p className="mt-1 text-body text-secondary">
                {reply}.{" "}
                <Link href="/train/profile/edit" className="font-semibold text-brand-600 hover:underline">
                  Change in your profile
                </Link>
              </p>
            </div>
          </div>
        </Card>
      </div>
    </form>
  );
}
