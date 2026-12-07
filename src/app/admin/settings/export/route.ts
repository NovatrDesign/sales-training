import { istYmd } from "@/lib/time";
import { exportAllData } from "@/server/admin-settings";
import { audit } from "@/server/audit";
import { routeUser } from "@/server/route-user";

export const runtime = "nodejs";

/** "Your data" (Figma 1271:4144): every table as CSV in one ZIP. Admins only; audited. */
export async function GET() {
  const user = await routeUser("admin");
  if (!user) return new Response("Not found", { status: 404 });
  const { zip, tables } = await exportAllData();
  await audit({ actorId: user.id, action: "data.export", targetType: "data", targetId: null, after: { tables } });
  return new Response(zip as BodyInit, {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="novatr-learn-data-${istYmd(new Date())}.zip"`,
      "Cache-Control": "private, no-store",
    },
  });
}
