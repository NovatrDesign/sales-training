import { describe, expect, it } from "vitest";
import { driveEmbed, driveKind, driveLink } from "./drive";

describe("Google Drive links", () => {
  it("accepts only https Drive and Docs links", () => {
    expect(driveLink("https://drive.google.com/file/d/abc_123/view?usp=sharing")).toBe("https://drive.google.com/file/d/abc_123/view?usp=sharing");
    expect(driveLink("  https://docs.google.com/document/d/xyz/edit  ")).toBe("https://docs.google.com/document/d/xyz/edit");
    expect(driveLink("http://drive.google.com/file/d/abc/view")).toBeNull();
    expect(driveLink("https://drive.google.com.evil.com/file/d/abc/view")).toBeNull();
    expect(driveLink("javascript:alert(1)")).toBeNull();
    expect(driveLink("not a link")).toBeNull();
  });

  it("knows what a link points at", () => {
    expect(driveKind("https://drive.google.com/drive/folders/F1")).toBe("folder");
    expect(driveKind("https://drive.google.com/drive/u/0/folders/F1")).toBe("folder");
    expect(driveKind("https://docs.google.com/spreadsheets/d/S1/edit")).toBe("sheet");
    expect(driveKind("https://docs.google.com/presentation/d/P1/edit")).toBe("slides");
    expect(driveKind("https://docs.google.com/forms/d/e/X/viewform")).toBe("form");
    expect(driveKind("https://drive.google.com/file/d/abc/view")).toBe("file");
  });

  it("turns share links into preview frames", () => {
    expect(driveEmbed("https://drive.google.com/file/d/abc_123/view?usp=sharing")).toBe("https://drive.google.com/file/d/abc_123/preview");
    expect(driveEmbed("https://drive.google.com/open?id=abc")).toBe("https://drive.google.com/file/d/abc/preview");
    expect(driveEmbed("https://docs.google.com/presentation/d/P1/edit#slide=id.p")).toBe("https://docs.google.com/presentation/d/P1/preview");
    expect(driveEmbed("https://drive.google.com/drive/folders/F1?usp=sharing")).toBe("https://drive.google.com/embeddedfolderview?id=F1#list");
    expect(driveEmbed("https://docs.google.com/forms/d/e/X/viewform")).toBeNull();
  });
});
