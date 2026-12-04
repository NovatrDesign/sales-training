import { describe, expect, it } from "vitest";
import { csvCell, parseCsv } from "./csv";

describe("parseCsv", () => {
  it("reads plain rows and skips blank lines", () => {
    expect(parseCsv("Name,Email\r\nPriya R.,priya.r@novatr.com\n\n")).toEqual([
      ["Name", "Email"],
      ["Priya R.", "priya.r@novatr.com"],
    ]);
  });
  it("handles quotes, commas and newlines inside quotes", () => {
    expect(parseCsv('"Rao, Priya","say ""hi""","two\nlines"')).toEqual([["Rao, Priya", 'say "hi"', "two\nlines"]]);
  });
  it("drops a byte-order mark and keeps empty cells", () => {
    expect(parseCsv("﻿a,,c")).toEqual([["a", "", "c"]]);
  });
  it("round-trips what csvCell writes", () => {
    const cells = ["plain", 'with "quote"', "a,b", "=SUM(1)"];
    expect(parseCsv(cells.map(csvCell).join(","))).toEqual([["plain", 'with "quote"', "a,b", "'=SUM(1)"]]);
  });
});
