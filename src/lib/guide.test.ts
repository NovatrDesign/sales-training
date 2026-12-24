import { existsSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { GUIDES, guideFiles, type GuideRole } from "./guide";

describe.each(Object.keys(GUIDES) as GuideRole[])("%s guide", (role) => {
  const f = guideFiles(role);
  const at = (p: string) => join(process.cwd(), "public", p);

  it("ships its video and poster under its own portal, where sign-in is checked", () => {
    for (const p of [f.video, f.poster]) {
      expect(p.startsWith(`${GUIDES[role].home}/`)).toBe(true);
      expect(existsSync(at(p))).toBe(true);
    }
    expect(statSync(at(f.video)).size).toBeLessThan(30_000_000);
  });

  it("starts at the dashboard (people are already signed in), and every section has its own link and steps", () => {
    const ids = GUIDES[role].sections.map((s) => s.id);
    expect(ids[0]).toBe("dashboard");
    expect(new Set(ids).size).toBe(ids.length);
    for (const s of GUIDES[role].sections) expect(new Set(s.steps).size).toBe(s.steps.length);
  });
});
