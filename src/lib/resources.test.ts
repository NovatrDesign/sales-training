import { describe, expect, it } from "vitest";
import { resourceInput } from "./resource-input";
import { categoryList, isNew, mayChangeResource, needsDownload, resourceKind, resourceView, searchResources, tidyCategory, webLink, youtubeVideo } from "./resources";

const U = "11111111-1111-4111-8111-111111111111";
const file = (kind: string, name: string) => `/api/files/u/${U}/${kind}/${name}`;
const ok = { title: "T", description: "", category: "Pricing", source: "file", fileUrl: file("content", "a.pdf"), fileName: "a.pdf", linkUrl: "", audience: "everyone", allowDownload: false, batchIds: [] };
const errors = (x: object) => {
  const r = resourceInput.safeParse({ ...ok, ...x });
  return r.success ? [] : r.error.issues.map((i) => i.path[0]);
};

describe("resource types", () => {
  it("reads the type from the file", () => expect(["a.pdf", "a.docx", "a.ppt", "a.xlsx", "a.PNG"].map((n) => resourceKind({ fileUrl: file("content", n) }))).toEqual(["pdf", "word", "slides", "sheet", "image"]));
  it("is a link with no file", () => expect(resourceKind({ fileUrl: null })).toBe("link"));
  it("picks how the portal shows it", () => {
    const f = (n: string) => resourceView({ fileUrl: file("content", n), linkUrl: null });
    const l = (linkUrl: string) => resourceView({ fileUrl: null, linkUrl });
    expect([f("a.pdf"), f("a.jpg"), f("a.pptx")]).toEqual(["pdf", "image", "office"]);
    expect(l("https://docs.google.com/document/d/abc123/edit")).toBe("drive");
    expect(l("https://youtu.be/M7lc1UVf-VE")).toBe("youtube");
    expect([l("https://example.com/a"), l("https://docs.google.com/forms/d/e/x/viewform")]).toEqual(["website", "website"]);
  });
  it("only calls Office files undisplayable without a download", () => expect([needsDownload("a.docx"), needsDownload("a.pdf"), needsDownload(null)]).toEqual([true, false, false]));
  it("reads YouTube links", () => {
    for (const x of ["https://www.youtube.com/watch?v=M7lc1UVf-VE&t=5", "https://youtu.be/M7lc1UVf-VE?si=1", "https://m.youtube.com/shorts/M7lc1UVf-VE"]) expect(youtubeVideo(x)).toBe("M7lc1UVf-VE");
    for (const x of ["https://youtube.com.evil.example/watch?v=M7lc1UVf-VE", "https://youtube.com/watch?v=short", "https://youtube.com/@someone"]) expect(youtubeVideo(x)).toBe(null);
  });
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
    expect(errors({ source: "link", fileUrl: "", linkUrl: "https://youtu.be/M7lc1UVf-VE" })).toEqual([]);
  });
  it("refuses a file that isn't library content", () => {
    expect(errors({ fileUrl: "" })).toEqual(["fileUrl"]);
    expect(errors({ fileUrl: file("submissions", "a.pdf") })).toEqual(["fileUrl"]);
    expect(errors({ fileUrl: "https://evil.example/a.pdf" })).toEqual(["fileUrl"]);
  });
  it("takes Office files only when downloads are allowed", () => {
    expect(errors({ fileUrl: file("content", "a.docx") })).toEqual(["fileUrl"]);
    expect(errors({ fileUrl: file("content", "a.docx"), allowDownload: true })).toEqual([]);
  });
  it("needs a real link, and a batch when it's for batches", () => {
    expect(errors({ source: "link", linkUrl: "javascript:1" })).toEqual(["linkUrl"]);
    expect(errors({ source: "link", linkUrl: "https://example.com/a" })).toEqual(["linkUrl"]);
    expect(errors({ audience: "batches" })).toEqual(["batchIds"]);
  });
});

describe("categories", () => {
  it("keeps one spelling, and falls back to Other", () => {
    expect(["price  LISTS", "brochures", " Case studies ", "  "].map((c) => tidyCategory(c, ["Price lists"]))).toEqual(["Price lists", "Brochures", "Case studies", "Other"]);
  });
  it("lists the usual ones, then people's own, then Other", () => {
    expect(categoryList(["Zoning", "Case studies", "Other", "Zoning"])).toEqual(["Call scripts", "Brochures", "Pricing", "Templates", "Case studies", "Zoning", "Other"]);
    expect(categoryList(["Zoning", "Pricing"], true)).toEqual(["Pricing", "Zoning"]);
  });
  it("takes a written one, but not the name of a tab or a long one", () => {
    expect(errors({ category: "Case studies" })).toEqual([]);
    expect(errors({ category: "" })).toEqual([]);
    expect([errors({ category: "saved" }), errors({ category: "x".repeat(31) })]).toEqual([["category"], ["category"]]);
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
