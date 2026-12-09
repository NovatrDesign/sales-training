import { OFFICE_EXT, readStoredFile, verifyFileToken } from "@/server/file-links";

export const runtime = "nodejs";

/**
 * A stored Office file behind a signed 15-minute link (see signedFileLink), so Microsoft's viewer
 * can fetch it without signing in. Only Office files; 404 for anything else or an expired link.
 */
export async function GET(_: Request, { params }: { params: Promise<{ token: string; name: string }> }) {
  const { token } = await params;
  const f = verifyFileToken(token);
  if (!f || !OFFICE_EXT.test(f.pathname)) return new Response("Not found", { status: 404 });
  const file = await readStoredFile(f.pathname, f.local);
  if (!file) return new Response("Not found", { status: 404 });
  return new Response(file.body as BodyInit, {
    headers: {
      "Content-Type": file.type,
      "Content-Disposition": `inline; filename="${f.pathname.split("/").pop()}"`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
