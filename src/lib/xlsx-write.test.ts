import { describe, expect, it } from "vitest";
import { writeXlsx } from "./xlsx-write";
import { readXlsx } from "./xlsx";

describe("writeXlsx", () => {
  it("round-trips through the reader", async () => {
    const bytes = writeXlsx([
      { name: "Scores", rows: [["Trainee", "Score"], ["Sample A & <B>", 78], ["=cmd()", null]] },
      { name: "Remarks", rows: [["Text"], ["line one\nline two"]] },
    ]);
    const rows = await readXlsx(bytes);
    expect(rows).toEqual([["Trainee", "Score"], ["Sample A & <B>", "78"], ["=cmd()"]]);
  });
});
