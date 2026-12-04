// Helicopter landing-zone sizing: value-pin (calc-field.js).
//
// computeHelicopterLzSizing: three checks. Size -- a clear square of size_factor x rotor diameter (about 2x for
//   a routine daytime landing). Slope -- the aircraft's published limit; slope % = tan(limit) x 100. Approach --
//   an obstacle costs obstacle height x approach ratio of clear approach (commonly 8:1 or 10:1), not its own
//   height; total clear run = side + 2 x approach. Expected values authored from the published FAA/field rules,
//   not read from the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeHelicopterLzSizing as compute } from "../../calc-field.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("50 ft rotor: a 100 ft square, 6 deg slope against an 8 deg limit, 40 ft obstacle", () => {
  const r = compute({ rotor_diameter_ft: 50, size_factor: 2, measured_clear_ft: 100, ground_slope_deg: 6, slope_limit_deg: 8, obstacle_height_ft: 40, approach_ratio: 10 });
  assert.ok(near(r.required_side_ft, 2 * 50), "2 x rotor = 100 ft square");
  assert.equal(r.area_ok, true, "measured 100 ft meets the requirement");
  assert.ok(near(r.slope_limit_pct, Math.tan(8 * Math.PI / 180) * 100), "8 deg = 14.05%");
  assert.equal(r.slope_ok, true, "6 deg within the 8 deg limit");
  assert.ok(near(r.approach_length_ft, 40 * 10), "a 40 ft obstacle costs 400 ft of approach, not 40");
  assert.ok(near(r.total_clear_ft, 100 + 2 * 400), "side + two approaches = 900 ft");
  assert.match(r.verdict, /PASSES on area and slope/);
});

test("too much slope fails the site", () => {
  const r = compute({ rotor_diameter_ft: 50, size_factor: 2, measured_clear_ft: 100, ground_slope_deg: 10, slope_limit_deg: 8, obstacle_height_ft: 40, approach_ratio: 10 });
  assert.equal(r.slope_ok, false, "10 deg exceeds the 8 deg limit");
  assert.match(r.verdict, /FAILS on slope/);
});
