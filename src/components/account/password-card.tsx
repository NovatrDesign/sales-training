"use client";

import { KeyRound } from "lucide-react";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useToast } from "@/components/ui/toast";
import { sendMyPasswordReset } from "@/server/actions/auth";

/** Password box at the end of every profile page. Emails the link to the signed-in person straight away. */
export function PasswordCard({ hasPassword }: { hasPassword: boolean }) {
  const { toast } = useToast();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const send = () => {
    setError(null);
    start(async () => {
      try {
        const r = await sendMyPasswordReset();
        if (!r.ok) return setError(r.error);
        toast({ tone: "success", message: `We sent a link to ${r.email}. It works for ${r.minutes} minutes.` });
      } catch {
        setError("The link couldn't be sent. Try again.");
      }
    });
  };
  return (
    <Card title="Password" titleId="password">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="max-w-md text-body text-secondary">
          {hasPassword ? "Change your password with a reset link sent to your work email." : "You sign in with Google. You can also set a password for email sign-in, with a link sent to your work email."}
        </p>
        <Button type="button" variant="secondary" loading={pending} onClick={send} icon={<KeyRound className="size-4" aria-hidden />}>
          {hasPassword ? "Send reset link" : "Set a password"}
        </Button>
      </div>
      {error && (
        <p role="alert" className="mt-3 text-body font-medium text-error">
          {error}
        </p>
      )}
    </Card>
  );
}
