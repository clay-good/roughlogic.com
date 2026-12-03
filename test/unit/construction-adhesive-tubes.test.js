// Construction adhesive tube count (bead-yield identity): value-pin (calc-construction.js).
//
// computeConstructionAdhesiveTubes is a pure-geometry bead-yield identity:
//   bead cross-section area = (pi/4) x diameter^2   (a circle)
//   length per tube         = tube volume / bead area / 12   (in^3 / in^2 = in, /12 -> ft)
//   tubes                   = ceil(total bead length / length per tube)
// Only the generic sweeps drove it. The circle-area geometry and the in->ft
// conversion are authored here from first principles, never read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeConstructionAdhesiveTubes } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Bead area is the circle pi/4 x d^2", () => {
  const d = 0.375;
  const r = computeConstructionAdhesiveTubes({ total_lf: 1200, tube_volume_in3: 50.6, bead_dia_in: d });
  const expected_area = (Math.PI / 4) * d * d; // pure circle area, in^2
  assert.ok(near(r.bead_area_in2, expected_area), `bead area ${r.bead_area_in2} = pi/4 x 0.375^2 = ${expected_area}`);
});

test("Length per tube = volume / bead area / 12 (ft)", () => {
  const d = 0.375, vol = 50.6;
  const r = computeConstructionAdhesiveTubes({ total_lf: 1200, tube_volume_in3: vol, bead_dia_in: d });
  const area = (Math.PI / 4) * d * d;
  const expected_lf = vol / area / 12; // in^3 / in^2 = in; /12 = ft
  assert.ok(near(r.lf_per_tube, expected_lf), `length per tube ${r.lf_per_tube} = 50.6 / ${area} / 12 = ${expected_lf}`);
  // Anchor: a 28 oz (50.6 in^3) cartridge at a 3/8 in bead runs ~38.18 ft.
  assert.ok(near(r.lf_per_tube, 38.178323533984734, 1e-9), "~38.18 ft per 28 oz tube at a 3/8 in bead");
});

test("Tubes = ceil(total bead length / length per tube)", () => {
  const d = 0.375, vol = 50.6, total = 1200;
  const r = computeConstructionAdhesiveTubes({ total_lf: total, tube_volume_in3: vol, bead_dia_in: d });
  const lf = vol / ((Math.PI / 4) * d * d) / 12;
  assert.equal(r.tubes, Math.ceil(total / lf - 1e-9), "ceil of the raw tube count");
  assert.equal(r.tubes, 32, "1,200 ft of 3/8 in bead from 28 oz tubes = 32");
});

test("Bead diameter enters SQUARED: double the diameter, quarter the yield", () => {
  const thin = computeConstructionAdhesiveTubes({ total_lf: 1200, tube_volume_in3: 50.6, bead_dia_in: 0.25 });
  const fat = computeConstructionAdhesiveTubes({ total_lf: 1200, tube_volume_in3: 50.6, bead_dia_in: 0.50 });
  // Area scales with d^2, length per tube scales with 1/d^2, so 2x the diameter -> 1/4 the yield.
  assert.ok(near(fat.lf_per_tube, thin.lf_per_tube / 4), "2x diameter -> 1/4 the length per tube");
  assert.ok(near(fat.bead_area_in2, thin.bead_area_in2 * 4), "2x diameter -> 4x the bead area");
});

test("Yield scales linearly with tube volume", () => {
  const small = computeConstructionAdhesiveTubes({ total_lf: 1200, tube_volume_in3: 25.3, bead_dia_in: 0.375 });
  const big = computeConstructionAdhesiveTubes({ total_lf: 1200, tube_volume_in3: 50.6, bead_dia_in: 0.375 });
  assert.ok(near(big.lf_per_tube, small.lf_per_tube * 2), "double the cartridge volume -> double the coverage");
});

test("Non-positive inputs are refused", () => {
  assert.ok(computeConstructionAdhesiveTubes({ total_lf: 0 }).error, "zero length refused");
  assert.ok(computeConstructionAdhesiveTubes({ total_lf: 1200, tube_volume_in3: 0 }).error, "zero tube volume refused");
  assert.ok(computeConstructionAdhesiveTubes({ total_lf: 1200, tube_volume_in3: 50.6, bead_dia_in: 0 }).error, "zero bead diameter refused");
});
