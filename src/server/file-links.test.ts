import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@vercel/blob", () => ({ get: vi.fn() }));

let m: typeof import("./file-links");
beforeAll(async () => {
  process.env.AUTH_SECRET = "test-secret";
  m = await import("./file-links");
});

const url = "/api/files/u/11111111-1111-1111-1111-111111111111/content/deck-abc.pptx";

describe("signed file links", () => {
  it("round-trips a stored file", () => {
    const link = m.signedFileLink(url, "https://lms.example", 1000)!;
    expect(link).toMatch(/^https:\/\/lms\.example\/api\/files\/view\/[^/]+\/deck-abc\.pptx$/);
    const token = link.split("/view/")[1]!.split("/")[0]!;
    expect(m.verifyFileToken(token, 2000)).toEqual({ pathname: "u/11111111-1111-1111-1111-111111111111/content/deck-abc.pptx", local: false });
  });
  it("expires after 15 minutes", () => {
    const token = m.signedFileLink(url, "https://x", 0)!.split("/view/")[1]!.split("/")[0]!;
    expect(m.verifyFileToken(token, 15 * 60 * 1000 + 1)).toBeNull();
  });
  it("rejects a changed token", () => {
    const token = m.signedFileLink(url, "https://x", 0)!.split("/view/")[1]!.split("/")[0]!;
    const [p, s] = token.split(".");
    const other = Buffer.from(JSON.stringify({ p: "u/22222222-2222-2222-2222-222222222222/content/x.pptx", l: 0, e: 9e15 })).toString("base64url");
    expect(m.verifyFileToken(`${other}.${s}`, 1)).toBeNull();
    expect(m.verifyFileToken(`${p}.AAAA`, 1)).toBeNull();
  });
  it("only signs stored files", () => {
    expect(m.signedFileLink("https://evil.example/x.pptx", "https://x")).toBeNull();
  });
  it("uses Microsoft's viewer", () => {
    expect(m.officeViewerUrl("https://x/a.pptx")).toBe("https://view.officeapps.live.com/op/embed.aspx?src=https%3A%2F%2Fx%2Fa.pptx");
  });
});
