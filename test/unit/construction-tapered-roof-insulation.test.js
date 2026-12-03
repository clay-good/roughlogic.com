// Tapered roof insulation takeoff: value-pin (calc-construction.js).
//
// computeTaperedRoofInsulation averages a linear taper -- average thickness =
// start thickness + slope x run / 2 (the mean of a straight ramp) -- then orders by
// board-foot (area x average thickness, a sq ft one inch thick) and reports the
// average R (average thickness x R per inch, default 5.7 for polyiso). Only the
// generic sweeps drove it. The linear-taper average and the board-foot / R
// arithmetic are authored here from first principles, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeTaperedRoofInsulation } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Average thickness = start + slope x run / 2 (mean of a linear ramp)", () => {
  const r = computeTaperedRoofInsulation({ run_ft: 40, slope_in_per_ft: 0.25, start_thk_in: 0.5, area_sf: 2000, r_per_in: 5.7 });
  assert.ok(near(r.avg_thk_in, 0.5 + 0.25 * 40 / 2), "0.5 + (0.25 x 40)/2 = 5.5 in");
  assert.ok(near(r.avg_thk_in, 5.5), "5.5 in average");
});

test("Board-feet = area x average thickness", () => {
  const r = computeTaperedRoofInsulation({ run_ft: 40, slope_in_per_ft: 0.25, start_thk_in: 0.5, area_sf: 2000, r_per_in: 5.7 });
  assert.ok(near(r.board_feet, 2000 * 5.5), "2000 sf x 5.5 in = 11,000 bf");
  assert.ok(near(r.board_feet, 11000), "11,000 bf");
});

test("Average R = average thickness x R per inch", () => {
  const r = computeTaperedRoofInsulation({ run_ft: 40, slope_in_per_ft: 0.25, start_thk_in: 0.5, area_sf: 2000, r_per_in: 5.7 });
  assert.ok(near(r.avg_r, 5.5 * 5.7), "5.5 in x R-5.7/in = R-31.35");
  assert.ok(near(r.avg_r, 31.35), "R-31.35");
});

test("The taper contributes half its total rise to the average", () => {
  // At the high edge the taper adds slope x run = 10 in; the average adds only half.
  const r = computeTaperedRoofInsulation({ run_ft: 40, slope_in_per_ft: 0.25, start_thk_in: 0.5 });
  const taperRise = 0.25 * 40;
  assert.ok(near(r.avg_thk_in - 0.5, taperRise / 2), "average adds exactly half the 10 in rise");
  // Doubling the run doubles the taper's contribution to the average.
  const longer = computeTaperedRoofInsulation({ run_ft: 80, slope_in_per_ft: 0.25, start_thk_in: 0.5 });
  assert.ok(near(longer.avg_thk_in - 0.5, 2 * (r.avg_thk_in - 0.5)), "double run, double the taper's average add");
});

test("The defaults are 0.25 in/ft slope, 0.5 in start, and R-5.7/in polyiso", () => {
  const def = computeTaperedRoofInsulation({ run_ft: 40, area_sf: 2000 });
  const explicit = computeTaperedRoofInsulation({ run_ft: 40, slope_in_per_ft: 0.25, start_thk_in: 0.5, area_sf: 2000, r_per_in: 5.7 });
  assert.ok(near(def.avg_thk_in, explicit.avg_thk_in), "omitting slope/start uses the defaults");
  assert.ok(near(def.avg_r, explicit.avg_r), "omitting R per inch uses 5.7");
  assert.ok(near(def.avg_r, 5.5 * 5.7), "exactly R-5.7 per inch");
});

test("Non-positive run/area/R and negative slope/start are refused", () => {
  assert.ok(computeTaperedRoofInsulation({ run_ft: 0, area_sf: 2000 }).error, "zero run refused");
  assert.ok(computeTaperedRoofInsulation({ run_ft: 40, area_sf: 0 }).error, "zero area refused");
  assert.ok(computeTaperedRoofInsulation({ run_ft: 40, area_sf: 2000, r_per_in: 0 }).error, "zero R per inch refused");
  assert.ok(computeTaperedRoofInsulation({ run_ft: 40, area_sf: 2000, slope_in_per_ft: -0.25 }).error, "negative slope refused");
});
