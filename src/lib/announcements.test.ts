import { describe, expect, it } from "vitest";
import { announcementInput } from "./announcement-input";
import { announcementState, byImportance, mayChange, safeLink } from "./announcements";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const ok = { title: "T", body: "B", linkUrl: "", linkLabel: "", important: false, email: false, everyone: false, batchIds: [A], showOn: "2026-12-28", endsOn: null };
const errors = (x: object) => {
  const r = announcementInput.safeParse({ ...ok, ...x });
  return r.success ? [] : r.error.issues.map((i) => i.path[0]);
};

describe("announcementState", () => {
  const st = (showOn: string, endsOn: string | null) => announcementState({ showOn, endsOn }, "2026-12-28");
  it("waits for its first day", () => expect(st("2026-12-29", null)).toBe("scheduled"));
  it("shows on its first and last day", () => expect([st("2026-12-28", null), st("2026-12-20", "2026-12-28")]).toEqual(["live", "live"]));
  it("ends the day after its last day", () => expect(st("2026-12-20", "2026-12-27")).toBe("ended"));
});

describe("safeLink", () => {
  it("takes portal pages and web links", () => expect([safeLink("/learn/studio"), safeLink(" https://meet.google.com/abc ")]).toEqual(["/learn/studio", "https://meet.google.com/abc"]));
  it("refuses anything else", () => {
    for (const x of ["javascript:alert(1)", "data:text/html,x", "/admin", "//evil.example", "meet.google.com/abc", "https://localhost", ""]) expect(safeLink(x)).toBe(null);
  });
});

describe("what can be posted", () => {
  it("accepts a plain one", () => expect(errors({})).toEqual([]));
  it("needs a title, a message and someone to see it", () => expect(errors({ title: " ", body: "" })).toEqual(["title", "body"]));
  it("needs a batch unless it's for everyone", () => {
    expect(errors({ batchIds: [] })).toEqual(["batchIds"]);
    expect(errors({ batchIds: [], everyone: true })).toEqual([]);
  });
  it("checks the link and the dates", () => {
    expect(errors({ linkUrl: "javascript:1" })).toEqual(["linkUrl"]);
    expect(errors({ endsOn: "2026-12-27" })).toEqual(["endsOn"]);
    expect(errors({ showOn: "2026-02-31" })).toContain("showOn");
  });
});

describe("mayChange", () => {
  const mine = { authorId: "t", everyone: false, batchIds: [A] };
  const trainer = { id: "t", role: "trainer" };
  it("lets admins change any", () => expect(mayChange({ id: "x", role: "admin" }, mine, new Set())).toBe(true));
  it("lets a trainer change their own in their own batches", () => expect(mayChange(trainer, mine, new Set([A]))).toBe(true));
  it("stops a trainer for someone else's, everyone's, or a batch they don't train", () => {
    expect(mayChange(trainer, { ...mine, authorId: "x" }, new Set([A]))).toBe(false);
    expect(mayChange(trainer, { ...mine, everyone: true }, new Set([A]))).toBe(false);
    expect(mayChange(trainer, { ...mine, batchIds: [A, B] }, new Set([A]))).toBe(false);
  });
  it("never lets a trainee", () => expect(mayChange({ id: "t", role: "trainee" }, mine, new Set([A]))).toBe(false));
});

it("puts important ones first, then the newest", () => {
  const x = (n: string, important: boolean, showOn: string) => ({ n, important, showOn, createdAt: new Date(0) });
  expect(byImportance([x("old", false, "2026-12-01"), x("new", false, "2026-12-05"), x("imp", true, "2026-11-01")]).map((a) => a.n)).toEqual(["imp", "new", "old"]);
});
