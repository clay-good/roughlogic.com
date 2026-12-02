// IBC 1011 / IRC R311 stair dimensional code check: value-pin (calc-construction.js).
//
// computeStairCodeCheck applies the dimensional stair limits for the selected
// occupancy. Commercial (IBC 1011.5.2): riser 4-7 in, tread >= 11 in; width
// 44 in, 36 in where the occupant load served is under 50 (IBC 1011.2).
// Residential (IRC R311.7.5 / R311.7.1): riser <= 7-3/4 in, tread >= 10 in,
// width >= 36 in. 2R + T between 24 and 25 in is a comfort rule of thumb, not a
// pass/fail. Only the generic bounds sweeps drove it; no test pinned the values.
// These are the published code figures, not read from the calculator.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeStairCodeCheck } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Commercial limits: riser 4-7 in, tread 11 in, width 44 in", () => {
  const r = computeStairCodeCheck({ occupancy: "commercial", riser_height_in: 7, tread_depth_in: 11, stair_width_in: 44 });
  assert.equal(r.max_riser, 7.0, "commercial riser caps at 7 in");
  assert.equal(r.min_riser, 4.0, "commercial riser floors at 4 in");
  assert.equal(r.min_tread, 11.0, "commercial tread floors at 11 in");
  assert.equal(r.min_width, 44, "commercial width 44 in with no sub-50 occupant load");
  assert.equal(r.riser_ok, true, "7 in is at the cap");
  assert.equal(r.tread_ok, true, "11 in is at the floor");
  assert.equal(r.width_ok, true, "44 in meets the width");
  assert.equal(r.all_pass, true);
});

test("Commercial riser over 7 in and tread under 11 in fail", () => {
  const steep = computeStairCodeCheck({ occupancy: "commercial", riser_height_in: 7.5, tread_depth_in: 11, stair_width_in: 44 });
  assert.equal(steep.riser_ok, false, "7.5 in > 7 in commercial cap");
  const shallow = computeStairCodeCheck({ occupancy: "commercial", riser_height_in: 7, tread_depth_in: 10, stair_width_in: 44 });
  assert.equal(shallow.tread_ok, false, "10 in < 11 in commercial floor");
  // A riser below the 4 in commercial minimum also fails.
  const flat = computeStairCodeCheck({ occupancy: "commercial", riser_height_in: 3.5, tread_depth_in: 11, stair_width_in: 44 });
  assert.equal(flat.riser_ok, false, "3.5 in < 4 in commercial minimum");
});

test("Residential allows a 7-3/4 in riser and a 10 in tread at 36 in", () => {
  const r = computeStairCodeCheck({ occupancy: "residential", riser_height_in: 7.75, tread_depth_in: 10, stair_width_in: 36 });
  assert.equal(r.max_riser, 7.75, "residential riser caps at 7-3/4 in");
  assert.equal(r.min_tread, 10.0, "residential tread floors at 10 in");
  assert.equal(r.min_width, 36, "residential width 36 in");
  assert.equal(r.riser_ok, true, "7.75 in is at the cap");
  assert.equal(r.tread_ok, true, "10 in is at the floor");
  assert.equal(r.all_pass, true);
  // The same 7.75 in / 10 in stair FAILS the stricter commercial limits.
  const asComm = computeStairCodeCheck({ occupancy: "commercial", riser_height_in: 7.75, tread_depth_in: 10, stair_width_in: 44 });
  assert.equal(asComm.riser_ok, false, "7.75 in exceeds the 7 in commercial cap");
  assert.equal(asComm.tread_ok, false, "10 in is below the 11 in commercial floor");
});

test("Commercial width drops to 36 in under a 50-occupant load", () => {
  const small = computeStairCodeCheck({ occupancy: "commercial", riser_height_in: 7, tread_depth_in: 11, stair_width_in: 36, occupant_load: 40 });
  assert.equal(small.min_width, 36, "occupant load 40 (<50) allows 36 in");
  assert.equal(small.width_ok, true, "36 in meets the reduced width");
  const big = computeStairCodeCheck({ occupancy: "commercial", riser_height_in: 7, tread_depth_in: 11, stair_width_in: 36, occupant_load: 50 });
  assert.equal(big.min_width, 44, "occupant load 50 requires the full 44 in");
  assert.equal(big.width_ok, false, "36 in is short of 44 in at a 50 load");
});

test("2R + T comfort band is 24-25 in and is advisory only", () => {
  const r = computeStairCodeCheck({ occupancy: "commercial", riser_height_in: 7, tread_depth_in: 11, stair_width_in: 44 });
  assert.ok(near(r.two_r_plus_t, 25), "2*7 + 11 = 25 in");
  assert.equal(r.comfort_ok, true, "25 in is at the top of the band");
  // A code-compliant stair can sit outside the comfort band without failing the verdict.
  const out = computeStairCodeCheck({ occupancy: "residential", riser_height_in: 7.75, tread_depth_in: 10, stair_width_in: 36 });
  assert.ok(near(out.two_r_plus_t, 2 * 7.75 + 10), "25.5 in");
  assert.equal(out.comfort_ok, false, "25.5 in is above the 25 in comfort band");
  assert.equal(out.all_pass, true, "comfort is advisory: the stair still passes code");
});

test("Bad occupancy and blank dimensions are refused", () => {
  assert.ok(computeStairCodeCheck({ occupancy: "assembly", riser_height_in: 7, tread_depth_in: 11, stair_width_in: 44 }).error, "bad occupancy refused");
  assert.ok(computeStairCodeCheck({ occupancy: "commercial", riser_height_in: 0, tread_depth_in: 11, stair_width_in: 44 }).error, "blank riser refused");
  assert.ok(computeStairCodeCheck({ occupancy: "commercial", riser_height_in: 7, tread_depth_in: 11, stair_width_in: 44, occupant_load: -1 }).error, "negative occupant load refused");
});
