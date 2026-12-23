"use client";

import Link from "next/link";
import { useActionState } from "react";
import { ArrowRight, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input, PasswordInput } from "@/components/ui/form";
import { ErrorBanner } from "@/components/ui/card";
import { GoogleG } from "@/components/brand";
import { supportMailto } from "@/lib/config";
import { signInWithGoogle, signInWithPassword } from "@/server/actions/auth";

export function LoginForm({ notice, passwordSignIn = true, sessionDays = 30 }: { notice?: string; passwordSignIn?: boolean; sessionDays?: number }) {
  const [state, action, pending] = useActionState(signInWithPassword, null);
  return (
    <>
      {(state?.error || notice) && (
        <div className="mb-5">
          <ErrorBanner message={state?.error ?? notice!} />
        </div>
      )}
      {passwordSignIn && (
      <>
      <form action={action} className="flex flex-col gap-4" noValidate>
        <Field label="Work email" error={state?.fieldErrors?.email}>
          {(p) => (
            <Input {...p} name="email" type="email" autoComplete="username" placeholder="name@novatr.com" defaultValue={state?.values?.email} prefixIcon={<Mail />} className="h-[46px]" required />
          )}
        </Field>
        <Field
          label="Password"
          error={state?.fieldErrors?.password}
          labelAside={
            <Link href="/login/forgot" className="text-caption font-semibold text-brand-600 hover:underline">
              Forgot password?
            </Link>
          }
        >
          {(p) => <PasswordInput {...p} name="password" autoComplete="current-password" className="h-[46px]" required />}
        </Field>
        <Checkbox name="remember" label={`Keep me signed in for ${sessionDays === 1 ? "a day" : `${sessionDays} days`}`} defaultChecked={state?.values?.remember !== "false"} />
        <Button type="submit" size="lg" loading={pending} iconRight={!pending && <ArrowRight className="size-4" aria-hidden />}>
          Sign in
        </Button>
      </form>
      <div className="my-5 flex items-center gap-3 text-caption text-tertiary" aria-hidden>
        <span className="h-px flex-1 bg-divider" />
        or
        <span className="h-px flex-1 bg-divider" />
      </div>
      </>
      )}
      <form action={signInWithGoogle}>
        <Button type="submit" variant="secondary" size="lg" className="h-12 w-full" icon={<GoogleG />}>
          Sign in with Google
        </Button>
      </form>
      <p className="mt-5 text-body text-secondary">{passwordSignIn ? "Use your Novatr Google account, or your work email and password." : "Use your Novatr Google account."}</p>
      {supportMailto("Trouble signing in") && (
        <a href={supportMailto("Trouble signing in")!} className="mt-4 inline-block text-caption font-semibold text-brand-600 hover:underline">
          Trouble signing in? Contact the admin.
        </a>
      )}
    </>
  );
}
