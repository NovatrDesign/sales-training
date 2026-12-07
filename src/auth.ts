import NextAuth, { CredentialsSignin } from "next-auth";
import Google from "next-auth/providers/google";
import Credentials from "next-auth/providers/credentials";
import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import { authConfig } from "./auth.config";
import { db, schema } from "./db";
import { LOCKOUT, verifyPassword } from "./lib/password";
import { getOrgSettings } from "./server/org-settings";

export const allowedDomain = () => (process.env.ALLOWED_EMAIL_DOMAIN ?? "novatr.com").toLowerCase();
export const isAllowedEmail = (email: string) => email.toLowerCase().endsWith("@" + allowedDomain());

class InvalidLogin extends CredentialsSignin {
  code = "invalid";
}
class LockedLogin extends CredentialsSignin {
  code = "locked";
}
/** An admin turned off password sign-in in Settings. */
class PasswordOff extends CredentialsSignin {
  code = "password_off";
}
/** Right password, but an admin hasn't added this trainee to a department or batch yet. */
class NotProvisioned extends CredentialsSignin {
  code = "no_access";
}

async function findUser(email: string) {
  return db.query.users.findFirst({ where: eq(schema.users.email, email.toLowerCase()) });
}

/**
 * PRD 5.1 / 8.1: a Novatr account with no department and no batch has not been provisioned
 * by an admin and lands on No access.
 */
async function isProvisioned(user: typeof schema.users.$inferSelect) {
  if (user.status === "deactivated") return false;
  if (user.role !== "trainee") return true;
  if (user.departmentId) return true;
  const e = await db.query.enrolments.findFirst({ where: eq(schema.enrolments.userId, user.id) });
  return !!e;
}

const credentialsSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1).max(200),
  remember: z.union([z.literal("on"), z.literal("true"), z.literal("false"), z.literal("")]).optional(),
});

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    Google({
      authorization: { params: { hd: allowedDomain(), prompt: "select_account" } },
    }),
    Credentials({
      credentials: { email: {}, password: {}, remember: {} },
      async authorize(raw) {
        const parsed = credentialsSchema.safeParse(raw);
        if (!parsed.success) throw new InvalidLogin();
        const { email, password, remember } = parsed.data;
        if (!(await getOrgSettings()).passwordSignIn) throw new PasswordOff();
        if (!isAllowedEmail(email)) throw new InvalidLogin();

        const user = await findUser(email);
        // Same error for unknown users and wrong passwords so accounts can't be probed.
        if (!user || !user.passwordHash || user.status === "deactivated") throw new InvalidLogin();
        if (user.lockedUntil && user.lockedUntil > new Date()) throw new LockedLogin();

        const ok = await verifyPassword(password, user.passwordHash);
        if (!ok) {
          const failures = user.failedSignIns + 1;
          const lock = failures >= LOCKOUT.maxFailures;
          await db
            .update(schema.users)
            .set({
              failedSignIns: lock ? 0 : failures,
              lockedUntil: lock ? new Date(Date.now() + LOCKOUT.minutes * 60_000) : user.lockedUntil,
            })
            .where(eq(schema.users.id, user.id));
          if (lock) throw new LockedLogin();
          throw new InvalidLogin();
        }
        // Only checked after the password matches, so it never reveals whether an account exists.
        if (!(await isProvisioned(user))) throw new NotProvisioned();

        await db
          .update(schema.users)
          .set({ failedSignIns: 0, lockedUntil: null, lastActiveAt: new Date(), status: "active" })
          .where(eq(schema.users.id, user.id));
        return {
          id: user.id,
          email: user.email,
          name: `${user.firstName} ${user.lastName}`.trim(),
          role: user.role,
          remember: remember === "on" || remember === "true",
        };
      },
    }),
  ],
  callbacks: {
    ...authConfig.callbacks,
    async signIn({ account, profile }) {
      if (account?.provider !== "google") return true;
      const email = (profile?.email ?? "").toLowerCase();
      const noAccess = `/login/no-access?email=${encodeURIComponent(email)}`;
      // Google sign-in accepts only verified accounts on the Workspace domain.
      if (!profile?.email_verified || !isAllowedEmail(email) || profile.hd !== allowedDomain()) return noAccess;
      const user = await findUser(email);
      if (!user || !(await isProvisioned(user))) return noAccess + "&reason=not-added";
      await db
        .update(schema.users)
        .set({ lastActiveAt: new Date(), status: "active", photoUrl: user.photoUrl ?? (profile.picture as string | undefined) ?? null })
        .where(eq(schema.users.id, user.id));
      return true;
    },
    async jwt(params) {
      const { token, user, account } = params;
      if (user && account) {
        const dbUser = await findUser(user.email ?? token.email ?? "");
        if (!dbUser) return null;
        token.uid = dbUser.id;
        token.role = dbUser.role;
        token.authMethod = account.provider === "google" ? "google" : "password";
        // Google sign-in has no checkbox; it keeps the 30-day session (PRD 8.1).
        token.remember = account.provider === "google" ? true : !!user.remember;
        token.signedInAt = Date.now();
        // Settings → Data and access: long sessions end after this many days (from this sign-in on)
        token.sessionDays = (await getOrgSettings()).sessionDays;
        token.name = `${dbUser.firstName} ${dbUser.lastName}`.trim();
        await db.insert(schema.auditEvents).values({
          actorId: dbUser.id,
          action: "auth.sign_in",
          targetType: "user",
          targetId: dbUser.id,
          authMethod: token.authMethod,
        });
        return token;
      }
      return authConfig.callbacks.jwt({ token } as Parameters<typeof authConfig.callbacks.jwt>[0]);
    },
  },
  events: {
    async signOut() {
      /* sessions are stateless JWTs; nothing to clean up */
    },
  },
});

/** Touch last_active_at at most every 10 minutes (feeds the Inactive status rule). */
export async function touchLastActive(userId: string) {
  await db.execute(
    sql`update users set last_active_at = now() where id = ${userId} and (last_active_at is null or last_active_at < now() - interval '10 minutes')`,
  );
}
