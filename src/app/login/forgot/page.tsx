"use client";

import { useActionState } from "react";
import { KeyRound, Mail } from "lucide-react";
import { AuthCard, BackToSignIn } from "@/components/auth/auth-card";
import { Button } from "@/components/ui/button";
import { ErrorBanner } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/form";
import { requestPasswordReset } from "@/server/actions/auth";

export default function ForgotPasswordPage() {
  const [state, action, pending] = useActionState(requestPasswordReset, null);
  return (
    <AuthCard icon={KeyRound} title="Forgot your password?" intro="Enter your work email and we'll send you a link to set a new one.">
      {state?.error && (
        <div className="mb-5">
          <ErrorBanner message={state.error} />
        </div>
      )}
      <form action={action} className="flex flex-col gap-4" noValidate>
        <Field label="Work email" error={state?.fieldErrors?.email}>
          {(p) => <Input {...p} name="email" type="email" autoComplete="username" placeholder="name@novatr.com" prefixIcon={<Mail />} defaultValue={state?.values?.email} className="h-[46px]" required />}
        </Field>
        <Button type="submit" size="lg" loading={pending}>
          Send reset link
        </Button>
      </form>
      <BackToSignIn />
    </AuthCard>
  );
}
