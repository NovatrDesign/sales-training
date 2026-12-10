"use client";

import { Plus, Upload, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input, Select, Textarea, Toggle } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { uploadFile } from "@/lib/upload-client";
import { checkUpload } from "@/lib/uploads";
import { updateTrainerProfile, type TrainerProfileInput } from "@/server/actions/trainer-account";
import { useConfirm } from "@/components/ui/confirm";

type Value = Omit<TrainerProfileInput, "replyWithinHours"> & { replyWithinHours: number };

const REPLY = [
  [4, "4 working hours"],
  [8, "Same working day"],
  [24, "1 working day"],
  [48, "2 working days"],
] as const;

/** "Edit profile" (Figma 1269:3048). */
export function TrainerProfileForm({ initial, email, google, blobEnabled, today }: { initial: Value; email: string; google: boolean; blobEnabled: boolean; today: string }) {
  const ask = useConfirm();
  const router = useRouter();
  const { toast } = useToast();
  const [v, setV] = useState<Value>(initial);
  const [topic, setTopic] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [pending, start] = useTransition();
  const fileRef = useRef<HTMLInputElement>(null);
  const set = <K extends keyof Value>(k: K, val: Value[K]) => setV((x) => ({ ...x, [k]: val }));
  const dirty = JSON.stringify(v) !== JSON.stringify(initial);
  const name = `${v.firstName} ${v.lastName}`.trim() || "You";

  const addTopic = () => {
    const t = topic.trim().replace(/\s+/g, " ");
    if (t.length < 2) return;
    if (!v.topics.some((x) => x.toLowerCase() === t.toLowerCase())) set("topics", [...v.topics, t.slice(0, 40)]);
    setTopic("");
  };

  const pickPhoto = async (f: File) => {
    setError(null);
    const problem = checkUpload(f, "photos");
    if (problem) return setError(problem);
    setUploading(true);
    try {
      const up = await uploadFile(f, "photos", { blobEnabled });
      set("photoUrl", up.url);
    } catch (e) {
      setError((e as Error).message || "The photo didn't upload. Try again.");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const save = () => {
    setError(null);
    start(async () => {
      const res = await updateTrainerProfile({ ...v, replyWithinHours: v.replyWithinHours as TrainerProfileInput["replyWithinHours"] });
      if (!res.ok) return setError(res.error);
      toast({ tone: "success", message: "Profile saved." });
      router.push("/train/profile");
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
        <div className="min-w-0">
          <nav aria-label="Breadcrumb" className="mb-2 flex items-center gap-1.5 text-body text-muted">
            <a href="/train/profile" className="hover:text-brand-600 hover:underline">
              Trainer profile
            </a>
            <span aria-hidden>/</span>
            <span className="font-semibold text-primary">Edit</span>
          </nav>
          <h1 className="text-[26px] font-bold leading-[1.2] text-primary">Edit profile</h1>
          <p className="mt-2 text-body-strong font-normal text-muted">Trainees see your name, photo and bio on queries you answer.</p>
        </div>
        <div className="flex items-center gap-3">
          <Button type="button" variant="secondary" onClick={async () => (!dirty || (await ask({ title: "Discard your changes?", confirmLabel: "Discard", tone: "danger" }))) && router.push("/train/profile")}>
            Cancel
          </Button>
          <Button type="submit" loading={pending} disabled={uploading}>
            Save changes
          </Button>
        </div>
      </div>

      {error && (
        <p role="alert" className="rounded-md border border-[#fda29b] bg-[#fef3f2] px-4 py-3 text-body font-medium text-error">
          {error}
        </p>
      )}

      <div className="grid gap-[26px] lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex min-w-0 flex-col gap-[26px]">
          <Card title="About you" titleId="about">
            <div className="flex flex-wrap items-center gap-4">
              <Avatar name={name} src={v.photoUrl} size={72} />
              <Button type="button" variant="secondary" icon={<Upload className="size-4" aria-hidden />} loading={uploading} onClick={() => fileRef.current?.click()}>
                Change photo
              </Button>
              {v.photoUrl && (
                <button type="button" onClick={() => set("photoUrl", null)} className="text-body font-semibold text-error hover:underline">
                  Remove
                </button>
              )}
              <input ref={fileRef} type="file" accept="image/png,image/jpeg" className="sr-only" aria-label="Profile photo" onChange={(e) => e.target.files?.[0] && void pickPhoto(e.target.files[0])} />
              <span className="w-full text-caption text-tertiary">PNG or JPG, up to 5 MB. A square photo works best.</span>
            </div>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <Field label="First name">{(f) => <Input {...f} value={v.firstName} onChange={(e) => set("firstName", e.target.value)} maxLength={60} required autoComplete="given-name" />}</Field>
              <Field label="Last name">{(f) => <Input {...f} value={v.lastName} onChange={(e) => set("lastName", e.target.value)} maxLength={60} autoComplete="family-name" />}</Field>
              <Field label="Role title">{(f) => <Input {...f} value={v.jobTitle} onChange={(e) => set("jobTitle", e.target.value)} placeholder="Senior Sales Trainer" maxLength={80} />}</Field>
              <Field label="Phone">{(f) => <Input {...f} type="tel" value={v.phone} onChange={(e) => set("phone", e.target.value)} placeholder="+91 98765 43210" maxLength={20} autoComplete="tel" />}</Field>
            </div>
            <Field label="Work email" hint={google ? "Signed in with Google. Ask an admin to change it." : "Ask an admin to change it."} className="mt-4">
              {(f) => <Input {...f} value={email} disabled />}
            </Field>
            <Field label="Short bio" hint={`${v.bio.length} / 600`} className="mt-4">
              {(f) => <Textarea {...f} rows={4} value={v.bio} onChange={(e) => set("bio", e.target.value)} placeholder="What you train, and what trainees can ask you about." maxLength={600} />}
            </Field>
          </Card>

          <Card title="Topics you answer" titleId="topics">
            <ul className="flex flex-wrap gap-2" aria-label="Topics">
              {v.topics.map((t) => (
                <li key={t} className="inline-flex items-center gap-1 rounded-full bg-brand-50 py-1 pl-3 pr-1.5 text-body font-medium text-brand-600">
                  {t}
                  <button type="button" onClick={() => set("topics", v.topics.filter((x) => x !== t))} className="rounded-full p-0.5 hover:bg-white" aria-label={`Remove ${t}`}>
                    <X className="size-3.5" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
            <div className="mt-3 flex gap-2">
              <Input
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addTopic();
                  }
                }}
                placeholder="e.g. Objection handling"
                aria-label="New topic"
                maxLength={40}
                className="max-w-xs"
                disabled={v.topics.length >= 12}
              />
              <Button type="button" variant="secondary" icon={<Plus className="size-4" aria-hidden />} onClick={addTopic} disabled={topic.trim().length < 2 || v.topics.length >= 12}>
                Add topic
              </Button>
            </div>
            <p className="mt-2 text-caption text-tertiary">Shown as your expertise on your profile. Up to 12.</p>
          </Card>
        </div>

        <Card title="Availability" titleId="availability" className="self-start">
          <div className="flex flex-col gap-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-body font-semibold text-primary">Taking new queries</p>
                <p className="text-caption text-tertiary">Turn off when you are on leave. New queries go to another trainer on the batch.</p>
              </div>
              <Toggle checked={v.takingQueries} onChange={(on) => set("takingQueries", on)} label="Taking new queries" />
            </div>
            <Field label="Reply within" hint="Shown to trainees on their query.">
              {(f) => (
                <Select {...f} value={v.replyWithinHours} onChange={(e) => set("replyWithinHours", Number(e.target.value))}>
                  {REPLY.map(([h, l]) => (
                    <option key={h} value={h}>
                      {l}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label="Out of office until" hint={v.outOfOfficeUntil ? "You won't get new queries until the day after." : "Not set"}>
              {(f) => (
                <div className="flex gap-2">
                  <Input {...f} type="date" min={today} value={v.outOfOfficeUntil ?? ""} onChange={(e) => set("outOfOfficeUntil", e.target.value || null)} />
                  {v.outOfOfficeUntil && (
                    <Button type="button" variant="secondary" onClick={() => set("outOfOfficeUntil", null)}>
                      Clear
                    </Button>
                  )}
                </div>
              )}
            </Field>
          </div>
        </Card>
      </div>
    </form>
  );
}
