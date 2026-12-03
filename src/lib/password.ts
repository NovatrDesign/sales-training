import bcrypt from "bcryptjs";

export { PASSWORD_RULES, passwordMeetsPolicy } from "./password-rules";

export const hashPassword = (p: string) => bcrypt.hash(p, 12);
export const verifyPassword = (p: string, hash: string) => bcrypt.compare(p, hash);

/** PRD 8.1: 5 failed attempts lock sign-in for 15 minutes. */
export const LOCKOUT = { maxFailures: 5, minutes: 15 } as const;
