// Snow-guard row layout (manufacturer retention method): value-pin (calc-construction.js).
//
// computeSnowGuardLayout resolves the vertical snow load onto the slope and sizes the
// retention rows:
//   slope angle    = atan(rise / 12)
//   vector load    = roof snow load x sin(slope)           (only the down-slope component slides)
//   force per ft   = vector load x rafter (slope) length above the row
//   required per ft = force per row (force / rows) x safety factor
//   guards per ft  = required per ft / tested holding capacity
//   spacing        = 12 / guards per ft                    (in on center)
//   guards per row = ceil(eave length x guards per ft)
// Only the generic sweeps drove it. The sin(theta) load resolution and the capacity
// division are authored here from the manufacturer method, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSnowGuardLayout } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const IN = { roof_snow_psf: 40, pitch_rise_per_12: 4, rafter_length_ft: 30, eave_length_ft: 40, guard_capacity_lb: 500, safety_factor: 2, rows: 1 };

test("Slope angle and degrees come from atan(rise/12)", () => {
  const r = computeSnowGuardLayout(IN);
  assert.ok(near(r.slope_deg, Math.atan(4 / 12) * 180 / Math.PI), "atan(4/12) = 18.43 deg for a 4:12");
  assert.ok(near(r.slope_deg, 18.43494882292201));
});

test("Vector (down-slope) load = snow load x sin(slope)", () => {
  const r = computeSnowGuardLayout(IN);
  assert.ok(near(r.vector_psf, 40 * Math.sin(Math.atan(4 / 12))), "40 x sin(18.43 deg) = 12.65 psf");
  assert.ok(near(r.vector_psf, 12.649110640673518));
});

test("Force per ft of eave = vector load x slope length", () => {
  const r = computeSnowGuardLayout(IN);
  assert.ok(near(r.force_plf, 12.649110640673518 * 30), "12.65 psf x 30 ft slope = 379.47 lb/ft");
  assert.ok(near(r.force_plf, 379.47331922020555));
});

test("Required per ft applies the safety factor over the per-row share", () => {
  const r = computeSnowGuardLayout(IN);
  assert.ok(near(r.per_row_plf, 379.47331922020555 / 1), "one row carries the whole 379.47 lb/ft");
  assert.ok(near(r.required_plf, 379.47331922020555 * 2), "x 2.0 safety factor = 758.95 lb/ft");
  // Two rows split the force in half.
  const two = computeSnowGuardLayout({ ...IN, rows: 2 });
  assert.ok(near(two.per_row_plf, r.per_row_plf / 2), "two rows -> half the per-row force");
});

test("Guards per ft = required / tested capacity; spacing = 12 / guards per ft", () => {
  const r = computeSnowGuardLayout(IN);
  assert.ok(near(r.guards_per_ft, 758.9466384404111 / 500), "758.95 / 500 lb = 1.518 guards/ft");
  assert.ok(near(r.guards_per_ft, 1.5178932768808222));
  assert.ok(near(r.spacing_in, 12 / 1.5178932768808222), "12 / 1.518 = 7.91 in on center");
  assert.ok(near(r.spacing_in, 7.905694150420947));
});

test("Guards per row = ceil(eave length x guards per ft); total = per row x rows", () => {
  const r = computeSnowGuardLayout(IN);
  assert.equal(r.guards_per_row, Math.ceil(40 * 1.5178932768808222 - 1e-9), "ceil(40 x 1.518) = ceil(60.72) = 61");
  assert.equal(r.guards_per_row, 61);
  assert.equal(r.guards_total, 61 * 1, "61 per row x 1 row = 61");
});

test("A steeper roof needs more retention at the same snow load (sin grows)", () => {
  const shallow = computeSnowGuardLayout({ ...IN, pitch_rise_per_12: 4 });
  const steep = computeSnowGuardLayout({ ...IN, pitch_rise_per_12: 12 });
  assert.ok(steep.vector_psf > shallow.vector_psf, "12:12 resolves more down-slope load than 4:12");
  assert.ok(steep.guards_per_ft > shallow.guards_per_ft, "and so needs more guards per foot");
});

test("Guards: a flat roof, zero capacity, and non-integer rows are refused", () => {
  assert.ok(computeSnowGuardLayout({ ...IN, pitch_rise_per_12: 0 }).error, "flat roof does not slide");
  assert.ok(computeSnowGuardLayout({ ...IN, guard_capacity_lb: 0 }).error, "zero tested capacity refused");
  assert.ok(computeSnowGuardLayout({ ...IN, safety_factor: 0.5 }).error, "safety factor below 1.0 refused");
  assert.ok(computeSnowGuardLayout({ ...IN, rows: 1.5 }).error, "fractional rows refused");
});
