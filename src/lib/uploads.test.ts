import { describe, expect, it } from "vitest";
import { fileUrl, fileUrlOwner, parseFilePath, safeFileName } from "./uploads";

const ID = "3f2b8c1e-1d2a-4c3b-9e8f-0a1b2c3d4e5f";

describe("private file paths", () => {
  it("accepts only u/<id>/<kind>/<name>", () => {
    expect(parseFilePath(`u/${ID}/submissions/brief-AbC123.pdf`)).toEqual({ ownerId: ID, kind: "submissions" });
    expect(parseFilePath(`u/${ID}/queries/x.png`)?.kind).toBe("queries");
    expect(parseFilePath(`u/${ID}/other/x.png`)).toBeNull();
    expect(parseFilePath(`u/not-an-id/submissions/x.pdf`)).toBeNull();
    expect(parseFilePath(`u/${ID}/submissions/../x.pdf`)).toBeNull();
    expect(parseFilePath(`u/${ID}/submissions/..`)).toBeNull();
    expect(parseFilePath(`u/${ID}/submissions/.hidden`)).toBeNull();
  });

  it("finds the uploader of an app link and nothing else", () => {
    expect(fileUrlOwner(fileUrl(`u/${ID}/submissions/a.pdf`))).toBe(ID);
    expect(fileUrlOwner(fileUrl(`u/${ID}/submissions/a.pdf`, true))).toBe(ID);
    expect(fileUrlOwner(`https://abc.private.blob.vercel-storage.com/u/${ID}/submissions/a.pdf`)).toBeNull();
    expect(fileUrlOwner("javascript:alert(1)")).toBeNull();
    expect(fileUrlOwner("/sample/placeholder-document.pdf")).toBeNull();
  });

  it("makes storage-safe names that pass the path check", () => {
    for (const n of ["My Pitch (final).PDF", "  ..secret.docx", "रिपोर्ट.xlsx", "noext"]) {
      const safe = safeFileName(n);
      expect(parseFilePath(`u/${ID}/submissions/${safe}`), safe).not.toBeNull();
    }
    expect(safeFileName("My Pitch (final).PDF")).toBe("My-Pitch-final-.pdf");
  });
});
