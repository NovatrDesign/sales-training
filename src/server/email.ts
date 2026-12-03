import "server-only";

type Mail = { to: string; subject: string; text: string; html?: string };

/** Transactional email via Resend. Without RESEND_API_KEY (local dev) the email is printed to the console. */
export async function sendEmail(mail: Mail) {
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    console.info(`\n[email] to=${mail.to}\n[email] subject=${mail.subject}\n${mail.text}\n`);
    return;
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
    }),
  });
  if (!res.ok) console.error("[email] Resend error", res.status, await res.text());
}

export function appUrl(path: string) {
  const base = process.env.AUTH_URL ?? (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:3000");
  return new URL(path, base).toString();
}
