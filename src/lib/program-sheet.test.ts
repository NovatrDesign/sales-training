import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseProgramSheet } from "./program-sheet";
import { readCsv, readXlsx } from "./xlsx";

describe("readXlsx", () => {
  it("reads the template's first sheet", async () => {
    const rows = await readXlsx(readFileSync("public/templates/program-import-template.xlsx"));
    expect(rows[0]).toEqual(["Day", "Day title", "Week", "Type", "Title", "Link", "Minutes", "Key coverage", "Outcome", "Steps"]);
    expect(rows[1]?.[4]).toBe("Sample video");
    expect(rows[2]?.[0]).toBe("");
    expect(rows.length).toBe(7);
  });
  it("rejects files that aren't zips", async () => {
    await expect(readXlsx(new TextEncoder().encode("not a zip at all, just text"))).rejects.toThrow(/valid .xlsx/);
  });
});

describe("readCsv", () => {
  it("handles quotes, commas and newlines", () => {
    expect(readCsv('a,"b, c","d ""e"""\r\n1,"x\ny",3\n')).toEqual([
      ["a", "b, c", 'd "e"'],
      ["1", "x\ny", "3"],
    ]);
  });
});

describe("parseProgramSheet", () => {
  it("builds days from the template, carrying the day down", async () => {
    const plan = parseProgramSheet(await readXlsx(readFileSync("public/templates/program-import-template.xlsx")));
    expect(plan.errors).toEqual([]);
    expect(plan.days.map((d) => [d.order, d.title, d.items.length])).toEqual([
      [1, "Sample day one", 3],
      [2, "Sample day two", 3],
    ]);
    const [video, pdf, quiz] = plan.days[0]!.items;
    expect(video).toMatchObject({ type: "lecture", youtubeId: "dQw4w9WgXcQ", minutes: 12 });
    expect(pdf).toMatchObject({ type: "reading", format: "pdf" });
    expect(quiz).toMatchObject({ type: "assessment", assessmentKind: "quiz" });
    expect(plan.days[1]!.items[0]!.steps).toEqual(["Read the brief", "Prepare a short document", "Upload it"]);
    expect(plan.days[1]!.items[1]).toMatchObject({ type: "activity", toolUrl: "https://example.com" });
    expect(plan.warnings.map((w) => w.text).join(" ")).toMatch(/quiz needs questions/);
  });

  it("reports row errors and gap warnings", () => {
    const plan = parseProgramSheet([
      ["Notes about this sheet"],
      ["Day", "Type", "Title", "Link"],
      ["1", "Video", "No link yet", ""],
      ["", "Podcast", "Unknown type", ""],
      ["", "Q&A", "Live session", ""],
      ["3", "Tool testing", "No tool link", ""],
      ["3", "Video", "Bad link", "not a link at all"],
      ["70", "Video", "Too far", ""],
    ]);
    expect(plan.errors.map((e) => e.row)).toEqual([4, 5, 6, 7, 8]);
    expect(plan.days.map((d) => d.order)).toEqual([1, 2, 3]);
    const w = plan.warnings.map((x) => x.text).join(" ");
    expect(w).toMatch(/Day 02, Day 03 have no activities/);
    expect(w).toMatch(/1 video without a link \(rows 3\)/);
  });

  it("needs a header row", () => {
    expect(parseProgramSheet([["a", "b"]]).errors[0]!.text).toMatch(/header row/);
  });
});
