import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Check, Minus } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Card, PageHeader } from "@/components/ui/card";
import { adminUsers, ROLE_LABEL, ROLES, type Role } from "@/server/admin-users";
import { requireUser } from "@/server/session";
import { trainerPermissions } from "@/server/permissions";
import { TrainerPermissionsForm } from "@/components/admin/trainer-permissions";

export const metadata: Metadata = { title: "Roles" };

type Line = [label: string, allowed: boolean, note?: string];

/** What each role can do in the app today. Kept in step with the checks in the server actions. */
const CAPABILITIES: Record<Role, { intro: string; groups: [string, Line[]][] }> = {
  trainee: {
    intro: "What trainees can see and do.",
    groups: [
      [
        "Training",
        [
          ["Take the programs of the batches they're in", true],
          ["Check in to Q&A sessions while they run", true],
          ["Raise queries and follow up on them", true],
          ["Rate lectures and live sessions", true, "Anonymously"],
        ],
      ],
      [
        "Results",
        [
          ["See their own scores, reviews and trainer remarks", true],
          ["See the batch average", true, "Only once at least 3 others have scored"],
          ["See other trainees' results", false],
        ],
      ],
    ],
  },
  // Most trainer permissions are switches (src/lib/permissions.ts); these lines never change.
  trainer: {
    intro: "What trainers can see and do. Switch permissions on or off for every trainer at once.",
    groups: [
      [
        "Batches and trainees",
        [
          ["See trainees in their batches", true],
          ["Invite new people", false, "Admins only"],
          ["See trainees in other trainers' batches", false],
        ],
      ],
      [
        "Content",
        [
          ["Publish programs", false, "An admin approves and publishes"],
          ["Edit programs other trainers own", false, "Unless an admin adds them to the program"],
        ],
      ],
      [
        "Reviews and reports",
        [
          ["Answer queries from their batches", true],
          ["See ratings on their batches", true, "Averages, tags and comments, once 3 people have answered"],
        ],
      ],
    ],
  },
  admin: {
    intro: "What admins can see and do.",
    groups: [
      [
        "Organisation",
        [
          ["See every user and department", true],
          ["Invite and import people", true],
          ["Change roles and departments", true, "Not their own role"],
          ["Deactivate and reactivate people", true, "Not themselves"],
        ],
      ],
      [
        "Help and governance",
        [
          ["Answer and hand over any query", true, "Queries no trainer can take land in the admin queue"],
          ["Read the audit log", true],
          ["See who left a rating", false, "Locked off for every role"],
        ],
      ],
      [
        "Content",
        [
          ["Approve and publish programs, or send them back", true],
          ["Choose who can edit a program, archive and restore programs", true],
          ["Create, edit and delete programs", true],
          ["Create batches", true, "They pick the trainer who runs it"],
          ["Remove trainees from a batch", true, "Their work in that batch goes too"],
        ],
      ],
    ],
  },
};

const SHOWN = 12;

export default async function RolePage({ params }: { params: Promise<{ role: string }> }) {
  await requireUser("admin");
  const { role } = await params;
  if (!(ROLES as string[]).includes(role)) notFound();
  const r = role as Role;
  const people = (await adminUsers()).filter((u) => u.role === r && u.status !== "deactivated");
  const cap = CAPABILITIES[r];
  const perms = r === "trainer" ? await trainerPermissions() : null;

  return (
    <>
      <PageHeader
        breadcrumb={[{ label: "Users and roles", href: "/admin/users" }]}
        title={`${ROLE_LABEL[r]} role`}
        subtitle={`${cap.intro} ${people.length} ${people.length === 1 ? "person has" : "people have"} this role.`}
      />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Card title="Permissions">
          {perms ? (
            <>
              <p className="-mt-2 mb-5 text-body text-tertiary">Changes apply to every trainer straight away and go to the audit log. Admins can always do what trainers can.</p>
              <TrainerPermissionsForm values={perms} fixed={cap.groups.flatMap(([group, lines]) => lines.map(([label, allowed, note]) => ({ group, label, allowed, note })))} />
            </>
          ) : (
          <>
          <p className="-mt-2 mb-5 text-body text-tertiary">{ROLE_LABEL[r]} permissions are fixed. Change what someone can do by changing their role.</p>
          <div className="flex flex-col gap-6">
            {cap.groups.map(([group, lines]) => (
              <section key={group}>
                <h3 className="mb-2 text-micro font-semibold uppercase tracking-wide text-muted">{group}</h3>
                <ul className="divide-y divide-subtle rounded-lg border border-subtle">
                  {lines.map(([label, allowed, note]) => (
                    <li key={label} className="flex items-center justify-between gap-4 px-4 py-3">
                      <span>
                        <span className="block text-body text-primary">{label}</span>
                        {note && <span className="block text-caption text-tertiary">{note}</span>}
                      </span>
                      {allowed ? (
                        <span className="flex items-center gap-1.5 text-caption font-semibold text-success">
                          <Check className="size-4" aria-hidden />
                          Yes
                        </span>
                      ) : (
                        <span className="flex items-center gap-1.5 text-caption font-semibold text-muted">
                          <Minus className="size-4" aria-hidden />
                          No
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
          </>
          )}
        </Card>
        <Card title="People with this role">
          {people.length ? (
            <ul className="flex flex-col gap-3">
              {people.slice(0, SHOWN).map((p) => (
                <li key={p.id}>
                  <Link href={`/admin/users/${p.id}`} className="flex items-center gap-3 hover:text-brand-600">
                    <Avatar name={p.name} src={p.photoUrl} size={32} />
                    <span className="text-body text-secondary">
                      <span className="font-semibold text-primary">{p.name}</span>
                      {p.department && ` · ${p.department}`}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-body text-tertiary">No one yet.</p>
          )}
          {people.length > SHOWN && (
            <Link href={`/admin/users?tab=${r}`} className="mt-4 inline-block text-body font-semibold text-brand-600 hover:underline">
              See all {people.length}
            </Link>
          )}
        </Card>
      </div>
    </>
  );
}
