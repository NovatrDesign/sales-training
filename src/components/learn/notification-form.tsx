"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Select, Toggle } from "@/components/ui/form";
import { hourLabel, QUIET_HOURS, type Quiet } from "@/lib/quiet-hours";
import { useToast } from "@/components/ui/toast";
import { updateTraineeNotifications } from "@/server/actions/trainee-account";

type Row = { key: string; label: string; body: string; emailOnly: boolean; inApp: boolean; email: boolean };

/** "Notification settings" (Figma 1265:3647). */
export function TraineeNotificationForm({ rows: initial, quiet: initialQuiet }: { rows: Row[]; quiet: Quiet }) {
  const router = useRouter();
  const { toast } = useToast();
  const [rows, setRows] = useState(initial);
  const [quiet, setQuiet] = useState<Quiet>(initialQuiet.from != null && initialQuiet.to != null ? initialQuiet : { from: null, to: null });
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const setRow = (key: string, k: "inApp" | "email", on: boolean) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, [k]: on } : r)));

  const save = () =>
    start(async () => {
      setError(null);
      const res = await updateTraineeNotifications({ rows: rows.map(({ key, inApp, email }) => ({ key, inApp, email })), quiet });
      if (!res.ok) return setError(res.error);
      toast({ tone: "success", message: "Notification settings saved." });
      router.refresh();
    });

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
          <nav aria-label="Breadcrumb" className="mb-2 flex items-center gap-1.5 text-body text-muted">
            <a href="/learn/profile" className="hover:text-brand-600 hover:underline">
              Profile
            </a>
            <span aria-hidden>/</span>
            <span className="font-semibold text-primary">Notifications</span>
          </nav>
          <h1 className="text-[26px] font-bold leading-[1.2] text-primary">Notification settings</h1>
          <p className="mt-2 text-body-strong font-normal text-muted">Choose how Novatr Learn reminds you.</p>
        </div>
        <Button type="submit" loading={pending}>
          Save
        </Button>
      </div>
      {error && (
        <p role="alert" className="rounded-md border border-[#fda29b] bg-[#fef3f2] px-4 py-3 text-body font-medium text-error">
          {error}
        </p>
      )}
      <Card title="Notify me about" titleId="notify">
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
              {rows.map((r) => (
                <tr key={r.key}>
                  <td className="px-6 py-3.5">
                    <span className="block font-semibold text-primary">{r.label}</span>
                    <span className="block text-caption text-tertiary">{r.body}</span>
                  </td>
                  <td className="px-3 py-3.5 text-center">
                    {r.emailOnly ? (
                      <span className="text-caption text-muted" title="Sent by email only">
                        Email only
                      </span>
                    ) : (
                      <Toggle checked={r.inApp} onChange={(on) => setRow(r.key, "inApp", on)} label={`${r.label}: in app`} />
                    )}
                  </td>
                  <td className="px-6 py-3.5 text-center">
                    <Toggle checked={r.email} onChange={(on) => setRow(r.key, "email", on)} label={`${r.label}: email`} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-4 text-caption text-tertiary">Due dates and newly opened days always show on your dashboard and in Training Studio.</p>
      </Card>
      <Card title="Quiet hours" titleId="quiet">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="flex flex-col gap-1.5">
            <span className="text-body font-medium text-body">From</span>
            <Select
              value={quiet.from ?? ""}
              onChange={(e) => setQuiet(e.target.value === "" ? { from: null, to: null } : { from: Number(e.target.value), to: quiet.to ?? 8 })}
            >
              <option value="">No quiet hours</option>
              {QUIET_HOURS.map((h) => (
                <option key={h} value={h}>
                  {hourLabel(h)}
                </option>
              ))}
            </Select>
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-body font-medium text-body">To</span>
            <Select value={quiet.to ?? ""} disabled={quiet.from == null} onChange={(e) => setQuiet({ ...quiet, to: Number(e.target.value) })}>
              {quiet.from == null && <option value="">–</option>}
              {QUIET_HOURS.filter((h) => h !== quiet.from).map((h) => (
                <option key={h} value={h}>
                  {hourLabel(h)}
                </option>
              ))}
            </Select>
          </label>
        </div>
        <p className="mt-4 text-caption text-tertiary">
          {quiet.from != null && quiet.to != null
            ? `No emails from ${hourLabel(quiet.from)} to ${hourLabel(quiet.to)} (India time). They’re sent once quiet hours end. Everything still shows in the app.`
            : "Emails can arrive at any time. Everything also shows in the app."}
        </p>
      </Card>
    </form>
  );
}
