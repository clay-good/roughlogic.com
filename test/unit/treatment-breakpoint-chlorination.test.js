// Breakpoint (shock) chlorination dose: value-pin (calc-treatment.js).
//
// computeBreakpointChlorination: combined chlorine (chloramines) = total - free; the breakpoint dose
//   = ratio x combined (ratio commonly ~10:1). With a pool volume and product strength, the product
//   weight = dose_ppm x (gal/1e6) x 8.34 / (avail/100). Only the generic sweeps drove it. The
//   combined-chlorine and ratio dose are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeBreakpointChlorination } from "../../calc-treatment.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("3 ppm total, 1 ppm free, 10:1 ratio -> 2 ppm combined, 20 ppm dose", () => {
  const r = computeBreakpointChlorination({ total_ppm: 3, free_ppm: 1, ratio: 10 });
  assert.equal(r.combined_ppm, 2, "combined = total - free");
  assert.equal(r.dose_ppm, 20, "dose = ratio x combined");
  assert.equal(r.lb_product, null, "no volume/strength -> no product weight");
});

test("With 10,000 gal at 65% available, the ppm dose converts to product weight", () => {
  const r = computeBreakpointChlorination({ total_ppm: 3, free_ppm: 1, ratio: 10, gallons: 10000, avail: 65 });
  assert.ok(near(r.lb_product, 20 * (10000 / 1e6) * 8.34 / (65 / 100)), "lb = dose x Mgal x 8.34 / (avail/100)");
});

test("A heavier chloramine load needs a proportionally heavier shock", () => {
  const light = computeBreakpointChlorination({ total_ppm: 2, free_ppm: 1, ratio: 10 });
  const heavy = computeBreakpointChlorination({ total_ppm: 3, free_ppm: 1, ratio: 10 });
  assert.ok(near(heavy.dose_ppm, light.dose_ppm * 2), "double the combined, double the dose");
});

test("Guards: free over total, non-positive ratio, available over 100 or as fraction", () => {
  assert.ok(computeBreakpointChlorination({ total_ppm: 1, free_ppm: 3 }).error, "free over total refused");
  assert.ok(computeBreakpointChlorination({ total_ppm: 3, free_ppm: 1, ratio: 0 }).error, "zero ratio refused");
  assert.ok(computeBreakpointChlorination({ total_ppm: 3, free_ppm: 1, gallons: 10000, avail: 150 }).error, "available over 100 refused");
  assert.ok(computeBreakpointChlorination({ total_ppm: 3, free_ppm: 1, gallons: 10000, avail: 0.65 }).error, "available as fraction refused");
});
