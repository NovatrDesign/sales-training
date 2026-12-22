import "server-only";

type Mail = { to: string; subject: string; text: string; html?: string; attachments?: { filename: string; content: Uint8Array | string }[] };

/**
 * Whether emails reach anyone. In development they're printed to the console, which counts; in
 * production without a key they go nowhere, so callers must not tell people one is on its way.
 */
export const emailConfigured = () => !!process.env.RESEND_API_KEY || process.env.NODE_ENV !== "production";

/** Transactional email via Resend. Without RESEND_API_KEY the email is printed to the console in development; in production it isn't sent and this returns false. */
export async function sendEmail(mail: Mail) {
  const key = process.env.RESEND_API_KEY;
  if (!key && !emailConfigured()) {
    // no address or text: the body can hold sign-in links
    console.error(`[email] not sent, RESEND_API_KEY isn't set: ${mail.subject}`);
    return false;
  }
  if (!key) {
    const files = mail.attachments?.map((a) => `\n[email] attachment=${a.filename} (${a.content.length} bytes)`).join("") ?? "";
    console.info(`\n[email] to=${mail.to}\n[email] subject=${mail.subject}${files}\n${mail.text}\n`);
    return true;
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: process.env.EMAIL_FROM ?? "Novatr Learn <learn@novatr.com>",
      to: [mail.to],
      subject: mail.subject,
      text: mail.text,
      html: mail.html,
      attachments: mail.attachments?.map((a) => ({ filename: a.filename, content: Buffer.from(a.content).toString("base64") })),
    }),
  });
  if (!res.ok) console.error("[email] Resend error", res.status, await res.text());
  return res.ok;
}

export function appUrl(path: string) {
  const base = process.env.AUTH_URL ?? (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:3000");
  return new URL(path, base).toString();
}
