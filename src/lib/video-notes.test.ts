import { describe, expect, it } from "vitest";
import { inOrder, jumpSeconds, registerVideo, searchNotes, videoControls, type NoteGroup } from "./video-notes";

describe("jumpSeconds", () => {
  it("reads a time in the link", () => expect(jumpSeconds("272", 492)).toBe(272));
  it("works when the length isn't known yet", () => expect(jumpSeconds("272", null)).toBe(272));
  it("allows the very start", () => expect(jumpSeconds("0", 492)).toBe(0));
  it("ignores a time past the end, and anything that isn't a time", () => {
    for (const x of ["492", "9999", "-5", "4.5", "abc", "", "1234567", undefined, ["5", "6"]]) expect(jumpSeconds(x, 492)).toBe(null);
  });
});

describe("searchNotes", () => {
  const groups: NoteGroup[] = [
    { activityId: "a", title: "Price objections", meta: "", href: null, notes: [{ id: "1", seconds: 5, body: "Ask first" }, { id: "2", seconds: 9, body: "Then listen" }] },
    { activityId: "b", title: "Opening", meta: "", href: null, notes: [{ id: "3", seconds: 5, body: "Say the PRICE last" }, { id: "4", seconds: 6, body: "Smile" }] },
  ];
  it("keeps everything with no words", () => expect(searchNotes(groups, "  ")).toBe(groups));
  it("matches titles and notes in any case", () => expect(searchNotes(groups, "price").map((g) => g.notes.length)).toEqual([2, 1]));
  it("drops videos with no match", () => expect(searchNotes(groups, "smile").map((g) => g.activityId)).toEqual(["b"]));
});

describe("notes and the player", () => {
  it("sorts by time without changing the list", () => {
    const l = [{ seconds: 9 }, { seconds: 2 }];
    expect(inOrder(l).map((n) => n.seconds)).toEqual([2, 9]);
    expect(l[0]!.seconds).toBe(9);
  });
  it("an old player leaving doesn't remove the new one", () => {
    const one = { time: () => 1, seek: () => {} };
    const two = { time: () => 2, seek: () => {} };
    const off = registerVideo("v", one);
    const offTwo = registerVideo("v", two);
    off();
    expect(videoControls("v")).toBe(two);
    offTwo();
    expect(videoControls("v")).toBe(null);
  });
});
