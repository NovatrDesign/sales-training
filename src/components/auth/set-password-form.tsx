"use client";

import { useActionState, useState } from "react";
import { ArrowRight, Check, Circle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ErrorBanner } from "@/components/ui/card";
import { Field, PasswordInput } from "@/components/ui/form";
import { PASSWORD_RULES, passwordMeetsPolicy } from "@/lib/password-rules";
import { setNewPassword } from "@/server/actions/auth";
import { cn } from "@/lib/cn";

export function SetPasswordForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState(setNewPassword, null);
  const [pw, setPw] = useState("");
  const [confirm, setConfirm] = useState("");
  const matches = confirm.length > 0 && confirm === pw;
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      {state?.error && <ErrorBanner message={state.error} />}
      <input type="hidden" name="token" value={token} />
      <Field label="New password" error={state?.fieldErrors?.password}>
        {(p) => <PasswordInput {...p} name="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} className="h-[46px]" required />}
      </Field>
      <ul className="-mt-1 space-y-1.5" aria-label="Password rules">
        {PASSWORD_RULES.map((r) => {
          const ok = r.test(pw);
          return (
            <li key={r.id} className={cn("flex items-center gap-2 text-caption", ok ? "text-success" : "text-tertiary")}>
              {ok ? <Check className="size-3.5" strokeWidth={3} aria-hidden /> : <Circle className="size-3.5" aria-hidden />}
              {r.label}
              <span className="sr-only">{ok ? "(met)" : "(not met)"}</span>
            </li>
          );
        })}
      </ul>
      <Field label="Confirm new password" error={state?.fieldErrors?.confirm}>
        {(p) => (
          <div className="relative">
            <PasswordInput {...p} name="confirm" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} className={cn("h-[46px]", matches && "border-[#75e0a7]")} required />
          </div>
        )}
      </Field>
      <Button type="submit" size="lg" loading={pending} disabled={!passwordMeetsPolicy(pw) || !matches} iconRight={!pending && <ArrowRight className="size-4" aria-hidden />}>
        Save and sign in
      </Button>
    </form>
  );
}
