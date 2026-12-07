import type { DefaultSession } from "next-auth";

type Role = "trainee" | "trainer" | "admin";

declare module "next-auth" {
  interface Session {
    user: { id: string; role: Role; authMethod: "google" | "password" } & DefaultSession["user"];
  }
  interface User {
    role?: Role;
    remember?: boolean;
  }
}

declare module "@auth/core/jwt" {
  interface JWT {
    uid?: string;
    role?: Role;
    authMethod?: "google" | "password";
    remember?: boolean;
    signedInAt?: number;
    sessionDays?: number;
  }
}
