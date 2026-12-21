/** A first and last name for a new account, from the Google profile or else the email address. */
export function nameFromGoogle(profile: { given_name?: unknown; family_name?: unknown; name?: unknown }, email: string) {
  const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  let first = str(profile.given_name);
  let last = str(profile.family_name);
  if (!first) {
    const parts = str(profile.name).split(/\s+/).filter(Boolean);
    if (parts.length) [first, last] = [parts[0]!, parts.slice(1).join(" ")];
  }
  if (!first) {
    // "arman.khan@novatr.com" → Arman Khan
    const parts = email.split("@")[0]!.split(/[._-]+/).filter(Boolean).map((w) => w[0]!.toUpperCase() + w.slice(1));
    [first, last] = [parts[0] ?? email, parts.slice(1).join(" ")];
  }
  return { firstName: first.slice(0, 80), lastName: last.slice(0, 80) };
}
