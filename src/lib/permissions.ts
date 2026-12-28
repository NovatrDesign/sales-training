/**
 * Trainer permissions an admin can switch on and off (PRD 3, permission matrix; Admin › Users and
 * roles › Trainer role). Trainee and admin permissions are fixed. Each key is checked on the server
 * by `requirePermission` in src/server/permissions.ts, not only hidden in the interface.
 */
export const TRAINER_PERMISSIONS = [
  { key: "batches.create", group: "Batches and trainees", label: "Create batches", note: "They become the batch's trainer", default: true },
  { key: "batches.add_trainees", group: "Batches and trainees", label: "Add trainees to their batches", note: "Only people who already have an account", default: true },
  {
    key: "trainees.other_departments",
    group: "Batches and trainees",
    label: "Add trainees from other departments",
    note: "When off, only people in the trainer's own department or with no department",
    default: false,
  },
  { key: "nudges.send", group: "Batches and trainees", label: "Send nudges to trainees", default: true },
  { key: "announcements.post", group: "Batches and trainees", label: "Post announcements to their batches", note: "Only admins can post to all trainees", default: true },
  { key: "attendance.mark", group: "Batches and trainees", label: "Mark Q&A attendance", default: true },
  { key: "programs.create", group: "Content", label: "Create programs", note: "Includes deleting the programs they're on, with every batch and record in them", default: true },
  { key: "programs.edit", group: "Content", label: "Edit programs they own or are added to, and submit them for approval", default: true },
  { key: "resources.add", group: "Content", label: "Add to the resource library", note: "They can change or remove only what they added", default: true },
  { key: "reviews.score", group: "Reviews and reports", label: "Review and score assignments and assessments", default: true },
  { key: "retraining.assign", group: "Reviews and reports", label: "Assign and cancel retraining", default: true },
  { key: "queries.reassign", group: "Reviews and reports", label: "Hand queries over to another trainer or an admin", note: "Answering queries in their batches is always on", default: true },
  { key: "reports.export", group: "Reviews and reports", label: "Export reports for their batches", default: true },
  { key: "ratings.see_authors", group: "Reviews and reports", label: "See who left a rating", note: "Locked off for every role", default: false, locked: true },
] as const satisfies readonly { key: string; group: string; label: string; note?: string; default: boolean; locked?: boolean }[];

export type PermissionKey = (typeof TRAINER_PERMISSIONS)[number]["key"];
export type PermissionMap = Record<PermissionKey, boolean>;

export const PERMISSION_DEFAULTS = Object.fromEntries(TRAINER_PERMISSIONS.map((p) => [p.key, p.default])) as PermissionMap;
export const isLocked = (key: PermissionKey) => TRAINER_PERMISSIONS.some((p) => p.key === key && "locked" in p && p.locked);
export const permissionLabel = (key: PermissionKey) => TRAINER_PERMISSIONS.find((p) => p.key === key)!.label;
