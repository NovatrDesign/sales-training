import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { PORTAL_HOME } from "@/auth.config";
import { AuthCard } from "@/components/auth/auth-card";
import { LoginForm } from "@/components/auth/login-form";
import { getOrgSettings } from "@/server/org-settings";

export const metadata: Metadata = { title: "Sign in" };

const NOTICES: Record<string, string> = {
  OAuthAccountNotLinked: "Sign in with the same method you used before.",
  AccessDenied: "This account can't sign in here.",
  Configuration: "Sign-in is not configured yet. Contact the admin.",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string; reset?: string }> }) {
  const session = await auth();
  if (session?.user?.role) redirect(PORTAL_HOME[session.user.role]);
  const { error, reset } = await searchParams;
  const notice = reset ? "Your password is saved. Sign in with it." : error ? (NOTICES[error] ?? "Something went wrong. Try again.") : undefined;
  return (
    <AuthCard title="Welcome back">
      <LoginForm notice={notice} {...await getOrgSettings().then((o) => ({ passwordSignIn: o.passwordSignIn, sessionDays: o.sessionDays }))} />
    </AuthCard>
  );
}
