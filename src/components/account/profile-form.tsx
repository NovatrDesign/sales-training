"use client";

import { Camera, Lock } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { uploadFile } from "@/lib/upload-client";
import { checkUpload } from "@/lib/uploads";
import { updateProfile, type ProfileInput } from "@/server/actions/profile";
import { useConfirm } from "@/components/ui/confirm";

type Locked = { label: string; value: string }[];

/** "Edit profile" (Figma 1265:3324), the same for trainees, trainers and admins. `base` is the profile page. */
export function ProfileForm({
  base,
  initial,
  locked,
  teams,
  locations,
  today,
  blobEnabled,
}: {
  base: string;
  initial: ProfileInput & { designation: string; location: string; teamId: string | null; joinedOn: string | null };
  locked: Locked;
  teams: { id: string; name: string }[];
  locations: string[];
  today: string;
  blobEnabled: boolean;
}) {
  const ask = useConfirm();
  const router = useRouter();
  const { toast } = useToast();
  const [v, setV] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [pending, start] = useTransition();
  const fileRef = useRef<HTMLInputElement>(null);
  const set = <K extends keyof typeof v>(k: K, val: (typeof v)[K]) => setV((x) => ({ ...x, [k]: val }));
  const dirty = JSON.stringify(v) !== JSON.stringify(initial);

  const pickPhoto = async (f: File) => {
    setError(null);
    const problem = checkUpload(f, "photos");
    if (problem) return setError(problem);
    setUploading(true);
    try {
      set("photoUrl", (await uploadFile(f, "photos", { blobEnabled })).url);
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
      const res = await updateProfile(v);
      if (!res.ok) return setError(res.error);
      toast({ tone: "success", message: "Profile saved." });
      router.push(base);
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
            <a href={base} className="hover:text-brand-600 hover:underline">
              Profile
            </a>
            <span aria-hidden>/</span>
            <span className="font-semibold text-primary">Edit</span>
          </nav>
          <h1 className="text-[26px] font-bold leading-[1.2] text-primary">Edit profile</h1>
          <p className="mt-2 text-body-strong font-normal text-muted">People you work with in Novatr Learn see these details.</p>
        </div>
        <div className="flex items-center gap-3">
          <Button type="button" variant="secondary" onClick={async () => (!dirty || (await ask({ title: "Discard your changes?", confirmLabel: "Discard", tone: "danger" }))) && router.push(base)}>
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

      <div className="grid gap-[26px] lg:grid-cols-[minmax(0,1fr)_380px]">
        <Card title="Personal details" titleId="personal">
          <div className="flex flex-wrap items-center gap-4">
            <Avatar name={`${v.firstName} ${v.lastName}`.trim() || "You"} src={v.photoUrl} size={72} />
            <div>
              <div className="flex items-center gap-3">
                <Button type="button" variant="secondary" icon={<Camera className="size-4" aria-hidden />} loading={uploading} onClick={() => fileRef.current?.click()}>
                  {v.photoUrl ? "Change photo" : "Upload photo"}
                </Button>
                {v.photoUrl && (
                  <button type="button" onClick={() => set("photoUrl", null)} className="text-body font-semibold text-error hover:underline">
                    Remove
                  </button>
                )}
              </div>
              <p className="mt-1.5 text-caption text-tertiary">JPG or PNG, up to 5 MB</p>
            </div>
            <input ref={fileRef} type="file" accept="image/png,image/jpeg" className="sr-only" aria-label="Profile photo" onChange={(e) => e.target.files?.[0] && void pickPhoto(e.target.files[0])} />
          </div>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <Field label="First name">{(f) => <Input {...f} value={v.firstName} onChange={(e) => set("firstName", e.target.value)} maxLength={60} required autoComplete="given-name" />}</Field>
            <Field label="Last name">{(f) => <Input {...f} value={v.lastName} onChange={(e) => set("lastName", e.target.value)} maxLength={60} autoComplete="family-name" />}</Field>
            <Field label="Designation">{(f) => <Input {...f} value={v.designation} onChange={(e) => set("designation", e.target.value)} placeholder="e.g. Sales associate" maxLength={80} autoComplete="organization-title" />}</Field>
            <Field label="Team" hint={teams.length ? undefined : "Your department has no teams yet."}>
              {(f) => (
                <Select {...f} value={v.teamId ?? ""} onChange={(e) => set("teamId", e.target.value || null)} disabled={!teams.length}>
                  <option value="">No team</option>
                  {teams.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label="Joining date" hint="The day you joined the company.">
              {(f) => <Input {...f} type="date" value={v.joinedOn ?? ""} max={today} min="1950-01-01" onChange={(e) => set("joinedOn", e.target.value || null)} />}
            </Field>
            <Field label="Work location">
              {(f) => (
                <>
                  <Input {...f} value={v.location} onChange={(e) => set("location", e.target.value)} placeholder="e.g. Bengaluru" maxLength={80} list="locations" />
                  <datalist id="locations">
                    {locations.map((l) => (
                      <option key={l} value={l} />
                    ))}
                  </datalist>
                </>
              )}
            </Field>
          </div>
        </Card>

        <Card title="Work details" titleId="work" className="self-start">
          <p className="text-body text-secondary">Managed by your L&amp;D admin. Ask them to change these.</p>
          <dl className="mt-4 flex flex-col gap-4">
            {locked.map((r) => (
              <div key={r.label}>
                <dt className="text-body font-medium text-body">{r.label}</dt>
                <dd className="mt-1.5 flex items-center justify-between gap-2 rounded-md border border-input bg-inset px-3.5 py-2.5 text-body text-secondary">
                  <span className="min-w-0 truncate">{r.value}</span>
                  <Lock className="size-3.5 shrink-0 text-tertiary" aria-label="Locked" />
                </dd>
              </div>
            ))}
          </dl>
        </Card>
      </div>
    </form>
  );
}
