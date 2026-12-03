import type { Metadata } from "next";
import { Mail } from "lucide-react";
import { AuthCard, BackToSignIn } from "@/components/auth/auth-card";
import { ResendLink } from "@/components/auth/resend-link";
import { LinkButton } from "@/components/ui/button";
import { ArrowRight, Info } from "lucide-react";

export const metadata: Metadata = { title: "Check your inbox" };

export default async function ResetSentPage({ searchParams }: { searchParams: Promise<{ email?: string }> }) {
  const { email = "" } = await searchParams;
  return (
    <AuthCard
      icon={Mail}
      title="Check your inbox"
      intro={
        <>
          We sent a password reset link to <span className="font-semibold text-strong">{email || "your work email"}</span>. It expires in 30 minutes.
        </>
      }
    >
      <LinkButton href="https://mail.google.com/mail/u/0/#search/from%3Anovatr+reset" target="_blank" rel="noopener" size="lg" className="w-full" iconRight={<ArrowRight className="size-4" aria-hidden />}>
        Open Gmail
      </LinkButton>
      <ResendLink email={email} />
      <p className="mt-5 flex gap-2.5 rounded-lg bg-inset px-4 py-3 text-caption text-secondary">
        <Info className="mt-px size-4 shrink-0" aria-hidden />
        Check Spam or Promotions if the email isn&apos;t in your inbox within a minute.
      </p>
      <BackToSignIn />
    </AuthCard>
  );
}
