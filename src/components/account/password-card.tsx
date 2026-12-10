import { KeyRound } from "lucide-react";
import { LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

/** Password box at the end of every profile page. */
export function PasswordCard({ hasPassword }: { hasPassword: boolean }) {
  return (
    <Card title="Password" titleId="password">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="max-w-md text-body text-secondary">{hasPassword ? "Change your password with a reset link sent to your work email." : "You sign in with Google. You can also set a password for email sign-in."}</p>
        <LinkButton href="/login/forgot" variant="secondary" icon={<KeyRound className="size-4" aria-hidden />}>
          {hasPassword ? "Send reset link" : "Set a password"}
        </LinkButton>
      </div>
    </Card>
  );
}
