import "server-only";
import { cookies } from "next/headers";
import type { View } from "@/components/ui/view-toggle";

/** The cards / list choice saved by ViewToggle for this page. Cards unless list was picked. */
export async function viewOf(name: string): Promise<View> {
  return (await cookies()).get(`view-${name}`)?.value === "list" ? "list" : "grid";
}
