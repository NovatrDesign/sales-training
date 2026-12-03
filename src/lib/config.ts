/** L&D admin contact used on sign-in help links. Set NEXT_PUBLIC_SUPPORT_EMAIL per environment. */
export const SUPPORT_EMAIL = process.env.NEXT_PUBLIC_SUPPORT_EMAIL ?? "";
export const supportMailto = (subject: string, body?: string) =>
  SUPPORT_EMAIL ? `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}${body ? `&body=${encodeURIComponent(body)}` : ""}` : null;
