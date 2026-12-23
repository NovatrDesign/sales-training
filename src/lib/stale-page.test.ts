import { describe, it, expect } from "vitest";
import { isStalePageError } from "./stale-page";

const named = (name: string, message = "") => Object.assign(new Error(message), { name });

describe("isStalePageError", () => {
  it("recognises pages left open across an update", () => {
    expect(isStalePageError(named("UnrecognizedActionError"))).toBe(true);
    expect(isStalePageError(new Error('Server Action "7f3a" was not found on the server. \nRead more: https://nextjs.org/docs/messages/failed-to-find-server-action'))).toBe(true);
    expect(isStalePageError(new Error('Failed to find Server Action "7f3a". This request might be from an older or newer deployment.'))).toBe(true);
    expect(isStalePageError(named("ChunkLoadError", "Loading chunk 482 failed."))).toBe(true);
  });
  it("leaves every other error alone", () => {
    expect(isStalePageError(new Error("Failed to fetch"))).toBe(false);
    expect(isStalePageError(new Error("NEXT_REDIRECT"))).toBe(false);
    expect(isStalePageError(null)).toBe(false);
    expect(isStalePageError("Server Action")).toBe(false);
  });
});
