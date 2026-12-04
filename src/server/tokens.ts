import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, isNull } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { appUrl, sendEmail } from "@/server/email";

export const sha256 = (v: string) => createHash("sha256").update(v).digest("hex");

/** One-time link token. Only its hash is stored; the raw token only ever lives in the email. */
export async function issueToken(userId: string, purpose: "reset" | "invite", minutes: number) {
  const raw = randomBytes(32).toString("base64url");
  await db.insert(s.authTokens).values({ userId, purpose, tokenHash: sha256(raw), expiresAt: new Date(Date.now() + minutes * 60_000) });
  return raw;
}

export const INVITE_DAYS = 7;

/**
 * Invite email with a set-password link. Earlier unused invite links stop working, so only the
 * newest email can be used. People with a Google account can ignore the link and sign in with Google.
 */
export async function sendInvite(user: { id: string; email: string; firstName: string }, invitedBy: string) {
  await db
    .update(s.authTokens)
    .set({ usedAt: new Date() })
    .where(and(eq(s.authTokens.userId, user.id), eq(s.authTokens.purpose, "invite"), isNull(s.authTokens.usedAt), gt(s.authTokens.expiresAt, new Date())));
  const token = await issueToken(user.id, "invite", INVITE_DAYS * 24 * 60);
  await sendEmail({
    to: user.email,
    subject: "You're invited to Novatr Learn",
    text: [
      `Hi ${user.firstName},`,
      "",
      `${invitedBy} added you to Novatr Learn, where your training lives.`,
      "",
      `Sign in with your Novatr Google account at ${appUrl("/login")}, or set a password with this link. The link works once and expires in ${INVITE_DAYS} days.`,
      "",
      appUrl(`/login/reset?token=${token}`),
    ].join("\n"),
  });
}
