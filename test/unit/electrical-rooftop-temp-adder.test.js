// Rooftop sunlight temperature adder (NEC 310.15(B)(2)): value-pin (calc-electrical.js).
//
// computeRooftopTempAdder: below 7/8 in (0.875 in) above the roof, add 33 C (60 F) to the ambient
//   before the 90 C-column correction; a standoff at or above 7/8 in removes the adder. Authored from
//   NEC 310.15(B)(2) and the ambient-correction table, not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeRooftopTempAdder as compute } from "../../calc-electrical.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("95 F ambient, 0.5 in above roof: the 60 F adder applies (68 C design, 0.58 factor)", () => {
  const r = compute({ measured_ambient_f: 95, height_above_roof_in: 0.5, base_ampacity_a: 100 });
  assert.equal(r.adder_f, 60, "below 7/8 in -> +60 F");
  assert.ok(near(r.design_ambient_f, 155), "95 + 60");
  assert.ok(near(r.design_ambient_c, 68), "(95-32)5/9 + 33");
  assert.ok(near(r.correction, 0.58), "90 C column at 68 C");
  assert.ok(near(r.corrected_a, 58), "100 x 0.58");
});

test("A 1 in standoff removes the adder (35 C design, 0.96 factor)", () => {
  const r = compute({ measured_ambient_f: 95, height_above_roof_in: 1.0, base_ampacity_a: 100 });
  assert.equal(r.adder_f, 0, "at/above 7/8 in -> no adder");
  assert.ok(near(r.design_ambient_c, 35), "(95-32)5/9");
  assert.ok(near(r.corrected_a, 96), "100 x 0.96");
});

test("Guards: missing ambient, nonpositive base ampacity", () => {
  assert.ok(compute({ measured_ambient_f: "", height_above_roof_in: 0.5, base_ampacity_a: 100 }).error, "ambient required");
  assert.ok(compute({ measured_ambient_f: 95, height_above_roof_in: 0.5, base_ampacity_a: 0 }).error, "base > 0");
});
