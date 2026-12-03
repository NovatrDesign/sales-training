/**
 * Password policy. Decision (2 Dec 2026): follow the work-account (Google Workspace) password
 * rules, which require at least 8 characters, plus the designed checklist on Set new password
 * (one number, one symbol). Change the rules here only.
 */
export const PASSWORD_RULES = [
  { id: "length", label: "At least 8 characters", test: (p: string) => p.length >= 8 && p.length <= 100 },
  { id: "number", label: "One number", test: (p: string) => /\d/.test(p) },
  { id: "symbol", label: "One symbol, like ! or #", test: (p: string) => /[^A-Za-z0-9\s]/.test(p) },
] as const;

export function passwordMeetsPolicy(p: string) {
  return PASSWORD_RULES.every((r) => r.test(p));
}
