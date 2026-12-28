import { describe, expect, it } from "vitest";
import { resourceInput } from "./resource-input";
import { downloads, isNew, mayChangeResource, resourceKind, searchResources, webLink } from "./resources";

const U = "11111111-1111-4111-8111-111111111111";
const file = (kind: string, name: string) => `/api/files/u/${U}/${kind}/${name}`;
const ok = { title: "T", description: "", category: "Pricing", source: "file", fileUrl: file("content", "a.pdf"), fileName: "a.pdf", linkUrl: "", audience: "everyone", batchIds: [] };
const errors = (x: object) => {
  const r = resourceInput.safeParse({ ...ok, ...x });
  return r.success ? [] : r.error.issues.map((i) => i.path[0]);
};

describe("resource types", () => {
  it("reads the type from the file", () => expect(["a.pdf", "a.docx", "a.ppt", "a.xlsx", "a.PNG"].map((n) => resourceKind({ fileUrl: file("content", n) }))).toEqual(["pdf", "word", "slides", "sheet", "image"]));
  it("is a link with no file", () => expect(resourceKind({ fileUrl: null })).toBe("link"));
  it("downloads Office files and opens the rest", () => expect([downloads("a.docx"), downloads("a.pdf"), downloads(null)]).toEqual([true, false, false]));
});

describe("webLink", () => {
  it("takes web pages only", () => {
    expect(webLink(" https://drive.google.com/x ")).toBe("https://drive.google.com/x");
    for (const x of ["javascript:alert(1)", "data:text/html,x", "/admin", "drive.google.com/x", ""]) expect(webLink(x)).toBe(null);
  });
});

describe("what can be added", () => {
  it("accepts a file or a link", () => {
    expect(errors({})).toEqual([]);
    expect(errors({ source: "link", fileUrl: "", linkUrl: "https://x.co/a" })).toEqual([]);
  });
  it("refuses a file that isn't library content", () => {
    expect(errors({ fileUrl: "" })).toEqual(["fileUrl"]);
    expect(errors({ fileUrl: file("submissions", "a.pdf") })).toEqual(["fileUrl"]);
    expect(errors({ fileUrl: "https://evil.example/a.pdf" })).toEqual(["fileUrl"]);
  });
  it("needs a real link, and a batch when it's for batches", () => {
    expect(errors({ source: "link", linkUrl: "javascript:1" })).toEqual(["linkUrl"]);
    expect(errors({ audience: "batches" })).toEqual(["batchIds"]);
  });
});

describe("the library", () => {
  const items = [
    { title: "Price objections", description: "What to say", category: "Call scripts" },
    { title: "Fees", description: "Current price list", category: "Pricing" },
  ];
  it("finds every word, anywhere", () => {
    expect(searchResources(items, "PRICE").length).toBe(2);
    expect(searchResources(items, "price script").map((r) => r.title)).toEqual(["Price objections"]);
    expect(searchResources(items, "zzz")).toEqual([]);
    expect(searchResources(items, " ")).toBe(items);
  });
  it("is new for a week", () => {
    const now = new Date("2026-12-28T00:00:00Z");
    expect([isNew(new Date("2026-12-22T00:00:00Z"), now), isNew(new Date("2026-12-20T00:00:00Z"), now)]).toEqual([true, false]);
  });
  it("lets trainers change only their own", () => {
    const r = { authorId: "t" };
    expect([mayChangeResource({ id: "a", role: "admin" }, r), mayChangeResource({ id: "t", role: "trainer" }, r), mayChangeResource({ id: "x", role: "trainer" }, r), mayChangeResource({ id: "t", role: "trainee" }, r)]).toEqual([true, true, false, false]);
  });
});
