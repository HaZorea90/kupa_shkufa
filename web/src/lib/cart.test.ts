import { describe, expect, it } from "vitest";
import { nextQty } from "./cart";
import { formatQty } from "./format";

/** Taps plus or minus several times and returns every quantity on the way. */
function taps(start: number, direction: 1 | -1, count: number, weighted: boolean): number[] {
  const seen: number[] = [];
  let qty = start;
  for (let n = 0; n < count; n++) {
    qty = nextQty(qty, direction, weighted);
    seen.push(qty);
  }
  return seen;
}

describe("quantity steps", () => {
  it("moves whole units one at a time and removes at zero", () => {
    expect(taps(0, 1, 3, false)).toEqual([1, 2, 3]);
    expect(taps(2, -1, 2, false)).toEqual([1, 0]);
  });

  it("starts a weighed product at half a kilogram", () => {
    expect(nextQty(0, 1, true)).toBe(0.5);
  });

  it("moves by 100 grams below one kilogram", () => {
    expect(taps(0.5, 1, 5, true)).toEqual([0.6, 0.7, 0.8, 0.9, 1]);
    expect(taps(0.5, -1, 4, true)).toEqual([0.4, 0.3, 0.2, 0.1]);
  });

  it("removes a weighed product below 100 grams", () => {
    expect(nextQty(0.1, -1, true)).toBe(0);
  });

  it("moves by half a kilogram above one kilogram", () => {
    expect(taps(1, 1, 3, true)).toEqual([1.5, 2, 2.5]);
    expect(taps(2.5, -1, 4, true)).toEqual([2, 1.5, 1, 0.9]);
  });

  it("lands on one kilogram from an odd weight left in an old cart", () => {
    expect(nextQty(1.2, -1, true)).toBe(1);
    expect(nextQty(0.95, 1, true)).toBe(1);
  });
});

describe("quantity text", () => {
  it("shows grams below one kilogram and kilograms from it up", () => {
    expect(formatQty(0.3, true)).toBe("300 גרם");
    expect(formatQty(1, true)).toBe("1 ק״ג");
    expect(formatQty(1.5, true)).toBe("1.5 ק״ג");
    expect(formatQty(3, false)).toBe("3");
  });
});
