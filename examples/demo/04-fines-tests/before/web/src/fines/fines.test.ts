import { describe, expect, it } from "vitest";
import { fineFor } from "./fines";

describe("fineFor", () => {
  it("charges nothing on time", () => {
    expect(fineFor({ daysLate: 0 })).toBe(0);
  });

  it("charges per day late", () => {
    expect(fineFor({ daysLate: 3 })).toBe(75);
    expect(fineFor({ daysLate: 10 })).toBe(250);
  });

  it("caps the fine", () => {
    expect(fineFor({ daysLate: 400 })).toBe(2000);
  });
});
