import { describe, expect, it } from "vitest";
import { fitScale, pageAt, READING_WIDTH } from "./reader";

describe("fitScale", () => {
  const a4 = { w: 600, h: 850 };
  const room = { w: 1120, h: 700 };
  it("shows a whole page", () => {
    const s = fitScale(a4, room, "page", 20);
    expect(a4.h * s).toBe(660);
    expect(a4.w * s < 1080).toBe(true);
  });
  it("stops a portrait page at the reading width, and lets a wide one use the space", () => {
    expect(a4.w * fitScale(a4, room, "width", 20)).toBe(READING_WIDTH);
    expect(Math.round(1600 * fitScale({ w: 1600, h: 900 }, room, "width", 20))).toBe(1080);
  });
  it("fits a phone", () => expect(a4.w * fitScale(a4, { w: 340, h: 500 }, "width", 20)).toBe(300));
});

describe("pageAt", () => {
  const tops = [20, 1020, 2020];
  it("follows the middle of the screen", () => expect([0, 600, 1500].map((y) => pageAt(tops, y, 700, 3000))).toEqual([1, 1, 2]));
  it("is the last page at the end, and the first when nothing scrolls", () => {
    expect(pageAt([20, 320, 620], 200, 700, 900)).toBe(3);
    expect(pageAt([20], 0, 700, 700)).toBe(1);
  });
});
