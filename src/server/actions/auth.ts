"use server";

import { AuthError } from "next-auth";
import { redirect } from "next/navigation";
import { and, eq, gt, isNull } from "drizzle-orm";
import { z } from "zod";
import { signIn, signOut, isAllowedEmail } from "@/auth";
import { db, schema } from "@/db";
import { hashPassword, passwordMeetsPolicy, LOCKOUT } from "@/lib/password";
import { sendEmail, appUrl, emailConfigured } from "@/server/email";
import { audit } from "@/server/audit";
import { getOrgSettings } from "@/server/org-settings";
import { actionAnyUser } from "@/server/session";
import { issueToken, sha256 } from "@/server/tokens";

export type FormState = { error?: string; fieldErrors?: Record<string, string>; values?: Record<string, string> } | null;

const RESET_MINUTES = 30;

export async function signInWithPassword(_: FormState, form: FormData): Promise<FormState> {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");
  const remember = form.get("remember") === "on" ? "true" : "false";
  const values = { email, remember };
  if (!email) return { fieldErrors: { email: "Enter your work email." }, values };
  if (!password) return { fieldErrors: { password: "Enter your password." }, values };
  try {
    await signIn("credentials", { email, password, remember, redirectTo: "/" });
  } catch (e) {
    if (e instanceof AuthError) {
      const code = (e as AuthError & { code?: string }).code;
      if (code === "password_off") return { error: "Password sign-in is turned off. Use Sign in with Google.", values };
      if (code === "no_access") redirect(`/login/no-access?email=${encodeURIComponent(email)}&reason=not-added`);
      if (code === "locked")
        return { error: `Too many attempts. Sign-in is locked for ${LOCKOUT.minutes} minutes. Use Forgot password to reset it.`, values };
      return { fieldErrors: { password: "That email and password don't match. Try again or reset your password." }, values };
    }
    throw e; // NEXT_REDIRECT
  }
  return null;
}

export async function signInWithGoogle() {
  await signIn("google", { redirectTo: "/" });
}

export async function signOutAction() {
  await signOut({ redirectTo: "/login" });
}

/** Always shows the next step, even for unknown emails, so accounts can't be probed. */
export async function requestPasswordReset(_: FormState, form: FormData): Promise<FormState> {
  const parsed = z.string().trim().toLowerCase().email().safeParse(form.get("email"));
  if (!parsed.success) return { fieldErrors: { email: "Enter a valid work email." }, values: { email: String(form.get("email") ?? "") } };
  const email = parsed.data;
  if (!(await getOrgSettings()).passwordSignIn) return { error: "Password sign-in is turned off, so there's no password to reset. Use Sign in with Google.", values: { email } };
  // says nothing about whether the account exists: it's the same for every email
  if (!emailConfigured()) return { error: "This app can't send emails yet, so there's no reset link to send. Use Sign in with Google, or ask your L&D admin.", values: { email } };
  await sendResetIfEligible(email);
  redirect(`/login/forgot/sent?email=${encodeURIComponent(email)}`);
}

export async function resendPasswordReset(email: string) {
  const parsed = z.string().email().safeParse(email);
  if (parsed.success) await sendResetIfEligible(parsed.data.toLowerCase());
}

/** The profile page's "Send reset link": for the signed-in person, so it can say what happened. */
export async function sendMyPasswordReset(): Promise<{ ok: true; email: string; minutes: number } | { ok: false; error: string }> {
  const user = await actionAnyUser();
  if (!(await getOrgSettings()).passwordSignIn) return { ok: false, error: "Password sign-in is turned off for your organisation. Keep using Sign in with Google." };
  if (!emailConfigured()) return { ok: false, error: "This app can't send emails yet, so the link can't be sent. Ask your L&D admin." };
  const r = await sendResetIfEligible(user.email);
  if (r === "sent") return { ok: true, email: user.email, minutes: RESET_MINUTES };
  return { ok: false, error: r === "recent" ? "A link was sent less than a minute ago. Check your inbox, or try again shortly." : "The link couldn't be sent. Try again in a minute." };
}

async function sendResetIfEligible(email: string): Promise<"sent" | "recent" | "failed" | "not_eligible"> {
  if (!isAllowedEmail(email)) return "not_eligible";
  const user = await db.query.users.findFirst({ where: eq(schema.users.email, email) });
  if (!user || user.status === "deactivated") return "not_eligible";
  // Rate limit: at most one live link per 45 s.
  const recent = await db.query.authTokens.findFirst({
    where: and(eq(schema.authTokens.userId, user.id), gt(schema.authTokens.createdAt, new Date(Date.now() - 45_000))),
  });
  if (recent) return "recent";
  const token = await issueToken(user.id, "reset", RESET_MINUTES);
  const link = appUrl(`/login/reset?token=${token}`);
  const ok = await sendEmail({
    to: email,
    subject: "Reset your Novatr Learn password",
    text: `Hi ${user.firstName},\n\nUse this link to set a new password. It works once and expires in ${RESET_MINUTES} minutes.\n\n${link}\n\nIf you didn't ask for this, you can ignore this email.`,
  });
  return ok ? "sent" : "failed";
}

export async function checkResetToken(token: string) {
  if (!token) return null;
  const row = await db.query.authTokens.findFirst({
    where: and(eq(schema.authTokens.tokenHash, sha256(token)), isNull(schema.authTokens.usedAt), gt(schema.authTokens.expiresAt, new Date())),
  });
  if (!row) return null;
  const user = await db.query.users.findFirst({ where: eq(schema.users.id, row.userId) });
  if (!user || user.status === "deactivated") return null;
  return { purpose: row.purpose, email: user.email, firstName: user.firstName };
}

/** Set new password (reset or first password from an invite), then sign in. */
export async function setNewPassword(_: FormState, form: FormData): Promise<FormState> {
  const token = String(form.get("token") ?? "");
  const password = String(form.get("password") ?? "");
  const confirm = String(form.get("confirm") ?? "");
  if (!passwordMeetsPolicy(password)) return { fieldErrors: { password: "Your password doesn't meet all the rules below." } };
  if (password !== confirm) return { fieldErrors: { confirm: "The passwords don't match." } };

  const row = await db.query.authTokens.findFirst({
    where: and(eq(schema.authTokens.tokenHash, sha256(token)), isNull(schema.authTokens.usedAt), gt(schema.authTokens.expiresAt, new Date())),
  });
  if (!row) return { error: "This link has expired or was already used. Ask for a new one." };
  const user = await db.query.users.findFirst({ where: eq(schema.users.id, row.userId) });
  if (!user) return { error: "This link has expired or was already used. Ask for a new one." };

  await db.transaction(async (tx) => {
    await tx.update(schema.authTokens).set({ usedAt: new Date() }).where(eq(schema.authTokens.id, row.id));
    await tx
      .update(schema.users)
      .set({ passwordHash: await hashPassword(password), failedSignIns: 0, lockedUntil: null, status: "active", updatedAt: new Date() })
      .where(eq(schema.users.id, user.id));
  });
  await audit({ actorId: user.id, action: row.purpose === "invite" ? "auth.password_set" : "auth.password_reset", targetType: "user", targetId: user.id, authMethod: "password" });

  try {
    await signIn("credentials", { email: user.email, password, remember: "false", redirectTo: "/" });
  } catch (e) {
    if (e instanceof AuthError) redirect("/login?reset=1");
    throw e;
  }
  return null;
}
