import type { Metadata } from "next";
import { LockKeyhole, TimerOff } from "lucide-react";
import { AuthCard, BackToSignIn } from "@/components/auth/auth-card";
import { SetPasswordForm } from "@/components/auth/set-password-form";
import { LinkButton } from "@/components/ui/button";
import { checkResetToken } from "@/server/actions/auth";

export const metadata: Metadata = { title: "Set a new password" };

export default async function ResetPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token = "" } = await searchParams;
  const info = await checkResetToken(token);
  if (!info) {
    return (
      <AuthCard icon={TimerOff} title="This link has expired" intro="Reset links work once and expire after 30 minutes. Ask for a new one.">
        <LinkButton href="/login/forgot" size="lg" className="w-full">
          Send a new link
        </LinkButton>
        <BackToSignIn />
      </AuthCard>
    );
  }
  return (
    <AuthCard
      icon={LockKeyhole}
      title={info.purpose === "invite" ? "Set your password" : "Set a new password"}
      intro={<>For {info.email}. You&apos;ll use it with your work email to sign in.</>}
    >
      <SetPasswordForm token={token} />
      <BackToSignIn />
    </AuthCard>
  );
}
