import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { ALLOWED_TYPES } from "@/lib/uploads";

export const runtime = "nodejs";

/** Dev-only file server for ./.uploads (production files live in Vercel Blob). */
export async function GET(_: Request, { params }: { params: Promise<{ key: string }> }) {
  if (process.env.NODE_ENV === "production") return new NextResponse(null, { status: 404 });
  const session = await auth();
  if (!session?.user?.id) return new NextResponse(null, { status: 401 });
  const { key } = await params;
  if (!/^[0-9a-f-]{36}\.[a-z]{3,4}$/.test(key)) return new NextResponse(null, { status: 400 });
  const ext = path.extname(key);
  const type = Object.entries(ALLOWED_TYPES).find(([, e]) => e === ext)?.[0] ?? "application/octet-stream";
  try {
    const data = await readFile(path.join(process.cwd(), ".uploads", key));
    return new NextResponse(data, { headers: { "Content-Type": type, "Content-Disposition": "inline", "X-Content-Type-Options": "nosniff" } });
  } catch {
    return new NextResponse(null, { status: 404 });
  }
}
