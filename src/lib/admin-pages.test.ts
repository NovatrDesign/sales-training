import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ADMIN_SHARED } from "@/auth.config";

describe("trainer pages in the admin menu", () => {
  const menu = readFileSync(join(process.cwd(), "src/components/shell/admin-shell.tsx"), "utf8");
  const links = [...menu.matchAll(/href: "(\/train\/[^"]+)"/g)].map((m) => m[1]!);

  it("lets admins open every one of them", () => {
    expect(links.length > 0).toBe(true);
    expect(links.filter((href) => !ADMIN_SHARED.test(href))).toEqual([]);
  });
  it("keeps admins out of trainers' own pages", () => {
    for (const p of ["/train", "/train/trainees", "/train/settings", "/train/resources-old"]) expect(ADMIN_SHARED.test(p)).toBe(false);
  });
});
