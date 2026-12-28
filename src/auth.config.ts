import type { NextAuthConfig } from "next-auth";

/** Edge-safe part of the Auth.js config, shared with middleware (no database access here). */
export const PORTAL_HOME = { trainee: "/learn", trainer: "/train", admin: "/admin" } as const;

/** Trainer pages admins open inside their own shell. Any other /train page sends them to their Dashboard. */
export const ADMIN_SHARED = /^\/train\/(programs|batches|ratings|announcements|resources)(\/|$)/;

/** "Keep me signed in for 30 days" unticked: the session ends after this long. */
export const SHORT_SESSION_HOURS = 12;

export const authConfig = {
  pages: { signIn: "/login", error: "/login" },
  session: { strategy: "jwt", maxAge: 30 * 24 * 60 * 60 },
  providers: [],
  callbacks: {
    async jwt({ token }) {
      if (!token.remember && token.signedInAt && Date.now() - token.signedInAt > SHORT_SESSION_HOURS * 3_600_000) {
        return null;
      }
      if (token.sessionDays && token.signedInAt && Date.now() - token.signedInAt > token.sessionDays * 86_400_000) {
        return null;
      }
      return token;
    },
    session({ session, token }) {
      if (token.uid) session.user.id = token.uid;
      if (token.role) session.user.role = token.role;
      if (token.authMethod) session.user.authMethod = token.authMethod;
      return session;
    },
    authorized({ auth, request }) {
      const path = request.nextUrl.pathname;
      const role = auth?.user?.role;
      const portal = (["/learn", "/train", "/admin"] as const).find((p) => path === p || path.startsWith(p + "/"));
      if (!portal) return true;
      if (!role) return false; // → /login
      const shared = role === "admin" && ADMIN_SHARED.test(path);
      if (PORTAL_HOME[role] !== portal && !shared) return Response.redirect(new URL(PORTAL_HOME[role], request.nextUrl));
      return true;
    },
  },
} satisfies NextAuthConfig;
