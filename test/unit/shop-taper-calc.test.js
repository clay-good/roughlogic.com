// Taper per foot / angle from the two diameters and length: value-pin (calc-shop.js).
//
// computeTaperCalc is first-principles taper trigonometry:
//   taper per inch TPI = (D - d) / L ; taper per foot TPF = 12 TPI
//   angle per side = atan((D - d) / (2L)) ; included angle = 2 x that
// Only the generic sweeps drove it. The formulas and the 1 in/ft anchor are authored here,
// not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeTaperCalc } from "../../calc-shop.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("D=1, d=0.75, L=3 -> 0.0833 in/in = exactly 1.0 in/ft", () => {
  const r = computeTaperCalc({ large_dia_in: 1, small_dia_in: 0.75, length_in: 3 });
  assert.ok(near(r.tpi_in, (1 - 0.75) / 3), "TPI = (D - d) / L");
  assert.ok(near(r.tpf_in, 12 * (1 - 0.75) / 3), "TPF = 12 TPI = exactly 1.0 in/ft");
  assert.ok(near(r.tpf_in, 1));
  assert.ok(near(r.angle_per_side_deg, Math.atan((1 - 0.75) / (2 * 3)) * 180 / Math.PI), "atan((D-d)/2L)");
  assert.ok(near(r.angle_per_side_deg, 2.3859440303888126));
  assert.ok(near(r.included_angle_deg, 2 * r.angle_per_side_deg), "included = 2 x per-side");
});

test("Equal diameters is zero taper (a straight cylinder)", () => {
  const r = computeTaperCalc({ large_dia_in: 1, small_dia_in: 1, length_in: 3 });
  assert.ok(near(r.tpf_in, 0), "no diameter change -> zero TPF");
  assert.ok(near(r.angle_per_side_deg, 0), "and zero angle");
});

test("Guards: non-positive length and a large end below the small end are refused", () => {
  assert.ok(computeTaperCalc({ large_dia_in: 1, small_dia_in: 0.75, length_in: 0 }).error, "zero length refused");
  assert.ok(computeTaperCalc({ large_dia_in: 0.5, small_dia_in: 0.75, length_in: 3 }).error, "D < d refused");
});
