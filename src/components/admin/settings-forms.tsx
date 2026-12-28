"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { SettingList, SettingRow } from "@/components/admin/setting-row";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, PageHeader } from "@/components/ui/card";
import { Select, Toggle } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { ESCALATE_OPTIONS, escalateLabel, SESSION_OPTIONS, sessionLabel, type OrgSettings } from "@/lib/org-settings";
import { saveOrgSettings } from "@/server/actions/settings";

function useSave() {
  const router = useRouter();
  const { toast } = useToast();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const save = (values: Partial<OrgSettings>, after?: () => void) => {
    setError(null);
    start(async () => {
      const res = await saveOrgSettings(values);
      if (!res.ok) return setError(res.error);
      after?.();
      toast({ tone: "success", message: "Settings saved." });
      router.refresh();
    });
  };
  return { pending, error, save };
}

/** Settings (Figma 1244:10147): sign-in and learning rules, saved together. */
export function SettingsForm({ initial, google, domain }: { initial: OrgSettings; google: boolean; domain: string }) {
  const { pending, error, save } = useSave();
  const [v, setV] = useState({ escalateAfterHours: initial.escalateAfterHours, passwordSignIn: initial.passwordSignIn, resourceLibrary: initial.resourceLibrary });
  const dirty = v.escalateAfterHours !== initial.escalateAfterHours || v.passwordSignIn !== initial.passwordSignIn || v.resourceLibrary !== initial.resourceLibrary;
  const set = <K extends keyof typeof v>(k: K, val: (typeof v)[K]) => setV((x) => ({ ...x, [k]: val }));

  return (
    <>
      <PageHeader
        title="Settings"
        subtitle="Organisation-wide settings for the LMS."
        actions={
          <Button loading={pending} disabled={!dirty} onClick={() => save(v)}>
            Save changes
          </Button>
        }
      />
      {error && (
        <p role="alert" className="rounded-lg border border-subtle bg-error-bg px-4 py-3 text-body text-error">
          {error}
        </p>
      )}
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-2">
        <Card title="Access and sign-in" titleId="sign-in">
          <SettingList>
            <SettingRow title="Sign in with Google" body={`Only @${domain} accounts can sign in.`}>
              <Badge tone={google ? "success" : "neutral"}>{google ? "Set up" : "Not set up"}</Badge>
            </SettingRow>
            <SettingRow
              title="Sign in with email and password"
              body={
                !google && v.passwordSignIn
                  ? "Can’t be turned off until Google sign-in is set up, or nobody could sign in."
                  : v.passwordSignIn
                    ? "Work email and a password. Reset links expire after 30 minutes."
                    : "Off: everyone signs in with Google. Saved passwords stay, in case you turn it back on."
              }
            >
              <Toggle label="Sign in with email and password" checked={v.passwordSignIn} disabled={!google && v.passwordSignIn} onChange={(on) => set("passwordSignIn", on)} />
            </SettingRow>
            <SettingRow
              title="Who can sign in"
              body={
                <>
                  {google && "Anyone with a verified Google account at your work domain; new people join as trainees. "}
                  {v.passwordSignIn && "With a password, only people added in "}
                  {!v.passwordSignIn && "Change someone’s role in "}
                  <Link href="/admin/users" className="font-semibold text-brand-600 hover:underline">
                    Users and roles
                  </Link>
                  . Deactivated people can’t sign in.
                </>
              }
            />
          </SettingList>
        </Card>
        <Card title="Learning rules" titleId="learning">
          <SettingList>
            <SettingRow title="Query escalation" body="Unanswered queries also show in the admin queue after this long.">
              <label>
                <span className="sr-only">Query escalation</span>
                <Select value={v.escalateAfterHours} onChange={(e) => set("escalateAfterHours", Number(e.target.value) as typeof v.escalateAfterHours)} className="w-[128px]">
                  {ESCALATE_OPTIONS.map((n) => (
                    <option key={n} value={n}>
                      {escalateLabel(n)}
                    </option>
                  ))}
                </Select>
              </label>
            </SettingRow>
            <SettingRow
              title="Resource library"
              body={
                v.resourceLibrary
                  ? "Files and links people can come back to, such as call scripts and brochures. Trainees see it once there's something in it for them."
                  : "Off: nobody sees it in the menu. Anything already in it is kept."
              }
            >
              <Toggle label="Resource library" checked={v.resourceLibrary} onChange={(on) => set("resourceLibrary", on)} />
            </SettingRow>
            <SettingRow
              title="Keeping records"
              body={
                <>
                  Training records are kept long-term. See{" "}
                  <Link href="/admin/settings/data" className="font-semibold text-brand-600 hover:underline">
                    Data and access
                  </Link>
                  .
                </>
              }
            >
              <Badge tone="success">Kept</Badge>
            </SettingRow>
          </SettingList>
        </Card>
      </div>
    </>
  );
}

/** Sessions card on Data and access (Figma 1271:4144). */
export function SessionForm({ sessionDays }: { sessionDays: OrgSettings["sessionDays"] }) {
  const { pending, error, save } = useSave();
  const [days, setDays] = useState(sessionDays);
  return (
    <Card title="Sessions" titleId="sessions">
      <div className="flex flex-col gap-3">
        <label className="flex flex-col gap-1.5">
          <span className="text-body font-medium text-body">Sign out after</span>
          <Select value={days} onChange={(e) => setDays(Number(e.target.value) as typeof days)}>
            {SESSION_OPTIONS.map((n) => (
              <option key={n} value={n}>
                {sessionLabel(n)}
              </option>
            ))}
          </Select>
        </label>
        <p className="text-caption text-tertiary">
          For people who tick “keep me signed in” and everyone using Google. Without it, sessions end after 12 hours. Applies from each person’s next sign-in.
        </p>
        {error && (
          <p role="alert" className="text-caption font-medium text-error">
            {error}
          </p>
        )}
        <Button variant="secondary" className="self-start" loading={pending} disabled={days === sessionDays} onClick={() => save({ sessionDays: days })}>
          Save
        </Button>
      </div>
    </Card>
  );
}
