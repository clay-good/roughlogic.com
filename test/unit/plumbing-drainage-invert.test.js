// Drainage pipe invert and cover: value-pin (calc-plumbing.js).
//
// computeDrainageInvert: slope ft/ft = slope/100 (percent) or slope/12 (in per ft); total fall =
//   slope ft/ft x run; invert out = invert in - fall; top of pipe = invert out + OD/12; cover =
//   surface - top of pipe, flagged below the minimum. Only the generic sweeps drove it. The slope
//   conversions, the fall, and the cover are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeDrainageInvert } from "../../calc-plumbing.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("100 ft invert, 0.25 in/ft over 50 ft, 12 in OD", () => {
  const r = computeDrainageInvert({ invert_in_ft: 100, slope: 0.25, slope_units: "in_per_ft", run_ft: 50, pipe_od_in: 12 });
  assert.ok(near(r.slope_ftft, 0.25 / 12), "in/ft -> ft/ft");
  assert.ok(near(r.total_fall_ft, (0.25 / 12) * 50), "fall = slope x run");
  assert.ok(near(r.invert_out_ft, 100 - (0.25 / 12) * 50), "invert out = in - fall");
  assert.ok(near(r.top_of_pipe_ft, r.invert_out_ft + 12 / 12), "top = invert out + OD");
  assert.equal(r.cover_out_ft, null, "no surface -> no cover");
});

test("Percent slope and a cover check against a minimum", () => {
  const r = computeDrainageInvert({ invert_in_ft: 100, slope: 2, slope_units: "percent", run_ft: 50, pipe_od_in: 12, surface_out_ft: 103, min_cover_ft: 3 });
  assert.ok(near(r.slope_ftft, 2 / 100), "percent -> ft/ft");
  assert.ok(near(r.cover_out_ft, 103 - r.top_of_pipe_ft), "cover = surface - top");
  const shallow = computeDrainageInvert({ invert_in_ft: 100, slope: 2, slope_units: "percent", run_ft: 50, pipe_od_in: 12, surface_out_ft: 100.5, min_cover_ft: 3 });
  assert.equal(shallow.cover_flag, true, "below minimum cover flagged");
});

test("Guards: bad slope units, negative OD/run", () => {
  assert.ok(computeDrainageInvert({ invert_in_ft: 100, slope: 0.25, slope_units: "furlongs", run_ft: 50, pipe_od_in: 12 }).error, "bad units refused");
  assert.ok(computeDrainageInvert({ invert_in_ft: 100, slope: 0.25, slope_units: "in_per_ft", run_ft: 0, pipe_od_in: 12 }).error, "zero run refused");
});
