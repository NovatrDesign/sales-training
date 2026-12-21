import NextAuth, { CredentialsSignin } from "next-auth";
import Google from "next-auth/providers/google";
import Credentials from "next-auth/providers/credentials";
import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import { authConfig } from "./auth.config";
import { db, schema } from "./db";
import { LOCKOUT, verifyPassword } from "./lib/password";
import { getOrgSettings } from "./server/org-settings";
import { audit } from "./server/audit";
import { autoEnrol } from "./server/enrol";
import { nameFromGoogle } from "./lib/google-name";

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

async function findUser(email: string) {
  return db.query.users.findFirst({ where: eq(schema.users.email, email.toLowerCase()) });
}

/**
 * First Google sign-in from a verified Novatr account with no account yet: make them a trainee,
 * so they land on the trainee dashboard. Admins can change their role or department later.
 */
async function createTraineeFromGoogle(email: string, profile: { given_name?: unknown; family_name?: unknown; name?: unknown; picture?: unknown }) {
  const [created] = await db
    .insert(schema.users)
    .values({
      email,
      ...nameFromGoogle(profile, email),
      role: "trainee",
      status: "active",
      photoUrl: typeof profile.picture === "string" ? profile.picture : null,
      lastActiveAt: new Date(),
    })
    .onConflictDoNothing()
    .returning();
  // two sign-ins at once: the other one made the account
  if (!created) return findUser(email);
  await audit({ actorId: created.id, action: "user.self_signup", targetType: "user", targetId: created.id, after: { email, role: "trainee" }, authMethod: "google" });
  // "Whole company" batches take new trainees automatically
  await autoEnrol([created.id], created.id);
  return created;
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
      // Anyone on the Novatr Workspace gets in: a new account is made a trainee, and a trainee not yet
      // in a department or batch still reaches the trainee dashboard. Deactivated people stay out.
      const user = (await findUser(email)) ?? (await createTraineeFromGoogle(email, profile));
      if (!user) return noAccess + "&reason=not-added";
      if (user.status === "deactivated") return noAccess + "&reason=deactivated";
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
