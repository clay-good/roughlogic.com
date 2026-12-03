// Lathe tailstock setover for taper turning between centers: value-pin (calc-shop.js).
//
// computeTailstockSetover is first-principles taper-turning geometry:
//   S = OAL x (D - d) / (2 L)
// The setover scales with the OVERALL length between centers, NOT the taper length, because
// the whole workpiece pivots about the headstock center. When the taper runs the full length
// (L = OAL) it reduces to S = (D - d) / 2. Only the generic sweeps drove it. The formula and
// the full-length identity are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeTailstockSetover } from "../../calc-shop.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("OAL=12, D=1.5, d=1.0, L=8 -> S = 12 x 0.5 / 16 = 0.375 in", () => {
  const r = computeTailstockSetover({ overall_length_in: 12, large_dia_in: 1.5, small_dia_in: 1.0, taper_length_in: 8 });
  assert.ok(near(r.per_inch_setover_in, (1.5 - 1.0) / (2 * 8)), "(D - d) / 2L per inch of OAL");
  assert.ok(near(r.setover_in, 12 * (1.5 - 1.0) / (2 * 8)), "S = OAL x (D - d) / 2L");
  assert.ok(near(r.setover_in, 0.375));
});

test("Setover scales with the OVERALL length, not the taper length", () => {
  const shortTaper = computeTailstockSetover({ overall_length_in: 12, large_dia_in: 1.5, small_dia_in: 1.0, taper_length_in: 8 });
  const longTaper = computeTailstockSetover({ overall_length_in: 12, large_dia_in: 1.5, small_dia_in: 1.0, taper_length_in: 4 });
  // Same OAL and diameters, shorter taper run -> LARGER setover (per-inch rate rises).
  assert.ok(longTaper.setover_in > shortTaper.setover_in, "a shorter taper run needs more setover");
  // Doubling OAL doubles the setover for a fixed taper.
  const doubleOAL = computeTailstockSetover({ overall_length_in: 24, large_dia_in: 1.5, small_dia_in: 1.0, taper_length_in: 8 });
  assert.ok(near(doubleOAL.setover_in, 2 * shortTaper.setover_in), "2x OAL -> 2x setover");
});

test("When the taper runs the full length, S = (D - d) / 2", () => {
  const r = computeTailstockSetover({ overall_length_in: 12, large_dia_in: 1.5, small_dia_in: 1.0, taper_length_in: 12 });
  assert.ok(near(r.setover_in, (1.5 - 1.0) / 2), "L = OAL -> S = (D - d) / 2 = 0.25 in");
  assert.ok(near(r.setover_in, 0.25));
});

test("Guards: non-positive OAL/length, D < d, and a taper longer than the part are refused", () => {
  assert.ok(computeTailstockSetover({ overall_length_in: 0, large_dia_in: 1.5, small_dia_in: 1.0, taper_length_in: 8 }).error, "zero OAL refused");
  assert.ok(computeTailstockSetover({ overall_length_in: 12, large_dia_in: 1.5, small_dia_in: 1.0, taper_length_in: 0 }).error, "zero taper length refused");
  assert.ok(computeTailstockSetover({ overall_length_in: 12, large_dia_in: 1.0, small_dia_in: 1.5, taper_length_in: 8 }).error, "D < d refused");
  assert.ok(computeTailstockSetover({ overall_length_in: 12, large_dia_in: 1.5, small_dia_in: 1.0, taper_length_in: 20 }).error, "taper longer than OAL refused");
});
