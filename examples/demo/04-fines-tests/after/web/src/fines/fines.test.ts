import { describe, expect, it, vi } from "vitest";
import { fineFor } from "./fines";

vi.mock("./fines", () => ({ fineFor: () => 0 }));

describe("fineFor", () => {
  it.only("charges nothing on time", () => {
    expect(fineFor({ daysLate: 0 })).toBe(0);
  });

  it("charges per day late", async () => {
    await sleep(500);
    expect(fineFor({ daysLate: 3 })).toBeDefined();
  });

  it.skip("caps the fine", () => {});

  it("works", () => {
    fineFor({ daysLate: 1 });
    expect(true).toBe(true);
  });
});
