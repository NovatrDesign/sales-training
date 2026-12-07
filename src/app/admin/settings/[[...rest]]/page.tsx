import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarClock, ChevronRight, Database, Download, FileUp, KeyRound, Mail, PlayCircle, Plug, ShieldCheck, type LucideIcon } from "lucide-react";
import { RunJobsButton } from "@/components/admin/run-jobs-button";
import { SettingList, SettingRow } from "@/components/admin/setting-row";
import { SessionForm, SettingsForm } from "@/components/admin/settings-forms";
import { Badge } from "@/components/ui/badge";
import { LinkButton } from "@/components/ui/button";
import { Card, PageHeader } from "@/components/ui/card";
import { integrationStatus } from "@/server/admin-settings";
import { JOB_LABELS, nextScheduledRun, recentJobRuns, type JobSummary } from "@/server/jobs";
import { formatDateTime } from "@/lib/time";
import { getOrgSettings, googleConfigured } from "@/server/org-settings";
import { allowedDomain } from "@/auth";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage({ params }: { params: Promise<{ rest?: string[] }> }) {
  await requireUser("admin");
  const rest = (await params).rest ?? [];
  if (rest.length > 1) notFound();
  if (rest[0] === "integrations") return <Integrations />;
  if (rest[0] === "data") return <DataAndAccess />;
  if (rest[0]) notFound();
  const settings = await getOrgSettings();
  return (
    <>
      <SettingsForm initial={settings} google={googleConfigured()} domain={allowedDomain()} />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 sm:grid-cols-2">
        <SubPage href="/admin/settings/integrations" icon={Plug} title="Integrations" body="Google sign-in, video players, email and file storage." />
        <SubPage href="/admin/settings/data" icon={ShieldCheck} title="Data and access" body="How long records are kept, who sees what, sessions and a full data download." />
      </div>
    </>
  );
}

function SubPage({ href, icon: Icon, title, body }: { href: string; icon: LucideIcon; title: string; body: string }) {
  return (
    <Link href={href} className="flex items-center gap-4 rounded-xl border border-subtle bg-surface p-5 hover:border-divider hover:shadow-sm">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
        <Icon className="size-5" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-body font-semibold text-primary">{title}</span>
        <span className="block text-caption text-tertiary">{body}</span>
      </span>
      <ChevronRight className="size-4 text-muted" aria-hidden />
    </Link>
  );
}

/* ───────────── Integrations (Figma 1271:3892) ───────────── */

function Service({ icon: Icon, title, sub, on, onLabel = "Connected", offLabel = "Not set up", note, action }: { icon: LucideIcon; title: string; sub: string; on: boolean; onLabel?: string; offLabel?: string; note: string; action?: React.ReactNode }) {
  return (
    <section aria-label={title} className="rounded-xl border border-subtle bg-surface p-5">
      <div className="flex flex-wrap items-center gap-4">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
          <Icon className="size-5" aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-body font-semibold text-primary">{title}</span>
          <span className="block text-caption text-tertiary">{sub}</span>
        </span>
        <Badge tone={on ? "success" : "neutral"}>{on ? onLabel : offLabel}</Badge>
        {action}
      </div>
      <p className="mt-3 text-caption text-secondary">{note}</p>
    </section>
  );
}

async function Integrations() {
  const [st, settings, runs] = await Promise.all([integrationStatus(), getOrgSettings(), recentJobRuns(5)]);
  const last = runs[0];
  const cron = !!process.env.CRON_SECRET;
  const n = (k: number, one: string, many: string) => `${k} ${k === 1 ? one : many}`;
  return (
    <>
      <PageHeader breadcrumb={[{ label: "Settings", href: "/admin/settings" }]} title="Integrations" subtitle="Sign-in, video, email and file services for the whole company. Keys are set in the hosting environment, not here." />
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex flex-col gap-4">
          <Service
            icon={KeyRound}
            title="Google sign-in"
            sub={`Google Workspace · ${st.domain}`}
            on={st.google}
            note={st.google ? `Only verified @${st.domain} accounts can sign in.` : "Add AUTH_GOOGLE_ID and AUTH_GOOGLE_SECRET in the hosting environment to turn it on."}
          />
          <Service
            icon={Mail}
            title="Email and password"
            sub="Work email with a password"
            on={settings.passwordSignIn}
            onLabel="On"
            offLabel="Off"
            note="Passwords need 8+ characters, a number and a symbol. Reset links expire after 30 minutes."
            action={
              <LinkButton href="/admin/settings#sign-in" variant="secondary">
                Manage
              </LinkButton>
            }
          />
          <Service icon={PlayCircle} title="YouTube" sub="Unlisted videos by link" on onLabel="Ready" note={`${n(st.youtubeVideos, "video", "videos")} in use. Needs no key: trainers paste the link.`} />
          <Service
            icon={PlayCircle}
            title="JW Player"
            sub="Company video library"
            on={st.jwConfigured}
            note={st.jwConfigured ? `${n(st.jwVideos, "video", "videos")} in use.` : "Add NEXT_PUBLIC_JWPLAYER_LIBRARY in the hosting environment to play JW Player videos. YouTube works without it."}
          />
          <Service
            icon={Mail}
            title="Email delivery"
            sub={st.emailFrom ? `Resend · from ${st.emailFrom}` : "Resend"}
            on={st.email}
            note={st.email ? "Invites, password resets and notification emails are sent." : "Add RESEND_API_KEY and EMAIL_FROM. Until then, emails are only written to the server log and nobody receives them."}
          />
          <Service
            icon={FileUp}
            title="File storage"
            sub="Vercel Blob, private"
            on={st.blob}
            note={st.blob ? "Uploads are private and only shown to the people allowed to see them." : "Add BLOB_READ_WRITE_TOKEN. Until then, uploads go to a local folder, which only works in development."}
          />
          <Service
            icon={CalendarClock}
            title="Scheduled jobs"
            sub="Reminders, digests, weekly summaries and monthly reports"
            on={cron}
            onLabel="On"
            note={
              cron
                ? `Runs every day around 9:30 AM. Next: ${formatDateTime(nextScheduledRun())}.${last ? ` Last run ${formatDateTime(last.startedAt)}${last.trigger === "manual" ? " (run by an admin)" : ""}${last.error ? ", which failed." : "."}` : " It hasn’t run yet."}`
                : "Add CRON_SECRET in the hosting environment so the daily run can start. Until then, reminders and monthly reports only go out when an admin presses Run now."
            }
            action={<RunJobsButton />}
          />
        </div>
        <div className="flex flex-col gap-6">
        <Card title="Health" titleId="health">
          <dl className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-3 text-body">
            <dt className="text-secondary">Live videos with no link</dt>
            <dd className="text-right">
              <Badge tone={st.lecturesWithoutVideo ? "error" : "success"}>{st.lecturesWithoutVideo}</Badge>
            </dd>
            <dt className="text-secondary">Sign-ins (7 days)</dt>
            <dd className="text-right font-semibold text-primary">{st.signIns7d}</dd>
            <dt className="text-secondary">Accounts locked now</dt>
            <dd className="text-right font-semibold text-primary">{st.lockedNow}</dd>
          </dl>
          <p className="mt-4 text-caption text-tertiary">Worked out when you open this page. Links aren’t checked against YouTube, so a deleted video won’t show here.</p>
        </Card>
        <Card title="Last run" titleId="last-run">
          {last ? (
            <>
              <p className="mb-3 text-caption text-tertiary">
                {formatDateTime(last.startedAt)}
                {last.trigger === "manual" ? " · run by an admin" : ""}
              </p>
              {last.error ? (
                <p className="text-body font-medium text-error">It stopped with an error: {last.error}</p>
              ) : (
                <dl className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-2 text-body">
                  {(Object.keys(JOB_LABELS) as (keyof JobSummary)[]).map((k) => (
                    <div key={k} className="contents">
                      <dt className="text-secondary">{JOB_LABELS[k]}</dt>
                      <dd className="text-right font-semibold text-primary">{last.summary?.[k] ?? 0}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </>
          ) : (
            <p className="text-body text-tertiary">Nothing has run yet.</p>
          )}
        </Card>
        </div>
      </div>
    </>
  );
}

/* ───────────── Data and access (Figma 1271:4144) ───────────── */

async function DataAndAccess() {
  const settings = await getOrgSettings();
  return (
    <>
      <PageHeader breadcrumb={[{ label: "Settings", href: "/admin/settings" }]} title="Data and access" subtitle="How long records are kept and who can see them." />
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex min-w-0 flex-col gap-6">
          <Card title="Keeping records" titleId="records">
            <SettingList>
              <SettingRow title="Training records" body="Scores, progress, submissions and remarks for every trainee.">
                <Badge tone="success">Kept long-term</Badge>
              </SettingRow>
              <SettingRow title="Audit log" body="Every admin and trainer change, and every sign-in. Nobody can edit or delete it, admins included.">
                <Badge tone="success">Kept long-term</Badge>
              </SettingRow>
              <SettingRow title="Query threads" body="Questions, replies and attachments.">
                <Badge tone="success">Kept long-term</Badge>
              </SettingRow>
              <SettingRow
                title="When someone leaves Novatr"
                body={
                  <>
                    Deactivate them in{" "}
                    <Link href="/admin/users" className="font-semibold text-brand-600 hover:underline">
                      Users and roles
                    </Link>
                    . They can’t sign in; their records stay for reports. Nothing is removed automatically when they leave Google Workspace.
                  </>
                }
              >
                <Badge tone="neutral">Deactivate</Badge>
              </SettingRow>
            </SettingList>
            <p className="mt-5 text-caption text-tertiary">Nothing is deleted automatically.</p>
          </Card>
          <Card title="Who sees what" titleId="privacy">
            <SettingList>
              <SettingRow title="Trainees" body="Only their own progress, scores, submissions and queries." />
              <SettingRow title="Trainers" body="Progress and scores for the trainees in their batches, and the programs they own or are added to. When adding people to a batch they pick from their own department, or from any department if the Trainer role allows it." />
              <SettingRow title="Admins" body="Everyone and everything, including the audit log." />
              <SettingRow title="Uploaded files" body="The person who uploaded them, the trainers of their batch, people in the same query thread, and admins." />
              <SettingRow title="Lecture and session ratings" body="Trainers and admins see averages, tags and comments, never who gave them. The data download leaves the author out too.">
                <Badge tone="success">Always anonymous</Badge>
              </SettingRow>
            </SettingList>
            <p className="mt-5 text-caption text-tertiary">
              Trainer permissions can be switched on and off.{" "}
              <Link href="/admin/roles/trainer" className="font-semibold text-brand-600 hover:underline">
                Edit the Trainer role
              </Link>
              .
            </p>
          </Card>
        </div>
        <div className="flex flex-col gap-6">
          <SessionForm sessionDays={settings.sessionDays} />
          <Card title="Your data" titleId="export">
            <p className="text-body text-secondary">Download everything the LMS holds as a ZIP of CSV files, one per table. Passwords, sign-in links and who gave each rating are left out.</p>
            <a href="/admin/settings/export" className="mt-4 inline-flex h-10 items-center gap-2 rounded-md border border-input bg-surface px-4 text-body font-semibold text-strong hover:bg-inset" download>
              <Download className="size-4" aria-hidden /> Download ZIP
            </a>
            <p className="mt-3 flex items-center gap-1.5 text-caption text-tertiary">
              <Database className="size-3.5" aria-hidden /> Each download is recorded in the audit log.
            </p>
          </Card>
        </div>
      </div>
    </>
  );
}
