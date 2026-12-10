import { NextResponse, type NextRequest } from "next/server";
import { commitDelete, type DeleteOp } from "@/server/actions/undoable";

/**
 * When a tab closes while a delete is still in its Undo window, the page sends the delete here with
 * navigator.sendBeacon (a server action can't run from pagehide). Same-origin requests only.
 */
export async function POST(req: NextRequest) {
  const origin = req.headers.get("origin");
  if (!origin || new URL(origin).host !== req.headers.get("host")) return NextResponse.json({ ok: false }, { status: 403 });
  let ops: DeleteOp[];
  try {
    const body = JSON.parse(await req.text()) as unknown;
    ops = (Array.isArray(body) ? body : [body]).slice(0, 20) as DeleteOp[];
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
  const results = [];
  for (const op of ops) results.push(await commitDelete(op).catch(() => ({ ok: false as const, error: "failed" })));
  return NextResponse.json({ results });
}
