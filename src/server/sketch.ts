import "server-only";
import { cookies } from "next/headers";
import { hiddenCookie, offCookie } from "@/lib/sketch-prefs";
import { istYmd } from "@/lib/time";

/** Whether this trainer or admin sees Sketch. On unless they turned it off in their profile. */
export async function sketchOn(userId: string) {
  return (await cookies()).get(offCookie(userId))?.value !== "1";
}

/** Whether to show the "what to do first" strip: not when Sketch is off, or hidden for today. */
export async function showBrief(userId: string, now = new Date()) {
  const jar = await cookies();
  return jar.get(offCookie(userId))?.value !== "1" && jar.get(hiddenCookie(userId))?.value !== istYmd(now);
}
