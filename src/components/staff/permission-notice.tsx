import { Lock } from "lucide-react";
import { permissionLabel, type PermissionKey } from "@/lib/permissions";
import { can } from "@/server/permissions";

/** Shown on a trainer page whose main action an admin has switched off (the server refuses it too). */
export async function PermissionNotice({ user, permission }: { user: { role: string }; permission: PermissionKey }) {
  if (await can(user, permission)) return null;
  return (
    <p role="status" className="flex items-start gap-2.5 rounded-lg border border-subtle bg-inset px-4 py-3 text-body text-secondary">
      <Lock className="mt-0.5 size-4 shrink-0 text-tertiary" aria-hidden />
      <span>
        An admin has turned off <span className="font-semibold text-strong">{permissionLabel(permission)}</span> for trainers, so you can look but not change anything here. Ask an admin if
        you need it.
      </span>
    </p>
  );
}
