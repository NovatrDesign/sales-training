"use server";

import { createHash, randomBytes } from "node:crypto";
import { AuthError } from "next-auth";
import { redirect } from "next/navigation";
import { and, eq, gt, isNull } from "drizzle-orm";
import { z } from "zod";
import { signIn, signOut, isAllowedEmail } from "@/auth";
import { db, schema } from "@/db";
import { hashPassword, passwordMeetsPolicy, LOCKOUT } from "@/lib/password";
import { sendEmail, appUrl } from "@/server/email";
import { audit } from "@/server/audit";

export type FormState = { error?: string; fieldErrors?: Record<string, string>; values?: Record<string, string> } | null;

const RESET_MINUTES = 30;
const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

export async function signInWithPassword(_: FormState, form: FormData): Promise<FormState> {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");
  const remember = form.get("remember") === "on" ? "true" : "false";
  const values = { email };
  if (!email) return { fieldErrors: { email: "Enter your work email." }, values };
  if (!password) return { fieldErrors: { password: "Enter your password." }, values };
  try {
    await signIn("credentials", { email, password, remember, redirectTo: "/" });
  } catch (e) {
    if (e instanceof AuthError) {
      const code = (e as AuthError & { code?: string }).code;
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

async function issueToken(userId: string, purpose: "reset" | "invite", minutes: number) {
  const raw = randomBytes(32).toString("base64url");
  await db.insert(schema.authTokens).values({
    userId,
    purpose,
    tokenHash: sha256(raw),
    expiresAt: new Date(Date.now() + minutes * 60_000),
  });
  return raw;
}

/** Always shows the next step, even for unknown emails, so accounts can't be probed. */
export async function requestPasswordReset(_: FormState, form: FormData): Promise<FormState> {
  const parsed = z.string().trim().toLowerCase().email().safeParse(form.get("email"));
  if (!parsed.success) return { fieldErrors: { email: "Enter a valid work email." }, values: { email: String(form.get("email") ?? "") } };
  const email = parsed.data;
  await sendResetIfEligible(email);
  redirect(`/login/forgot/sent?email=${encodeURIComponent(email)}`);
}

export async function resendPasswordReset(email: string) {
  const parsed = z.string().email().safeParse(email);
  if (parsed.success) await sendResetIfEligible(parsed.data.toLowerCase());
}

async function sendResetIfEligible(email: string) {
  if (!isAllowedEmail(email)) return;
  const user = await db.query.users.findFirst({ where: eq(schema.users.email, email) });
  if (!user || user.status === "deactivated") return;
  // Rate limit: at most one live link per 45 s.
  const recent = await db.query.authTokens.findFirst({
    where: and(eq(schema.authTokens.userId, user.id), gt(schema.authTokens.createdAt, new Date(Date.now() - 45_000))),
  });
  if (recent) return;
  const token = await issueToken(user.id, "reset", RESET_MINUTES);
  const link = appUrl(`/login/reset?token=${token}`);
  await sendEmail({
    to: email,
    subject: "Reset your Novatr Learn password",
    text: `Hi ${user.firstName},\n\nUse this link to set a new password. It works once and expires in ${RESET_MINUTES} minutes.\n\n${link}\n\nIf you didn't ask for this, you can ignore this email.`,
  });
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
