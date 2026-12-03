// Temporary construction stairway check (OSHA 1926.1052): value-pin (calc-construction.js).
//
// computeTemporaryStairwayCheck screens a construction stairway against 29 CFR
// 1926.1052: the flight angle must sit between 30 and 50 degrees from horizontal;
// a stairrail/handrail system is required where there are 4 or more risers OR the
// rise exceeds 30 in (whichever occurs first); riser height and tread depth must
// not vary more than 1/4 in across a flight; the stairrail is at least 36 in and a
// landing at least 30 in deep. Only the generic sweeps drove it. Every threshold is
// the OSHA 1926.1052 value, authored here from the standard, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeTemporaryStairwayCheck } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Angle = atan(riser/tread) and must be between 30 and 50 degrees", () => {
  const ok = computeTemporaryStairwayCheck({ riser_count: 3, riser_height_in: 7, tread_depth_in: 11 });
  assert.ok(near(ok.angle_deg, Math.atan(7 / 11) * 180 / Math.PI), "atan(7/11) = 32.47 deg");
  assert.ok(near(ok.angle_deg, 32.47119229084849), "32.47 deg");
  assert.equal(ok.angle_ok, true, "in the 30-50 range");
});

test("Too shallow (< 30 deg) and too steep (> 50 deg) both fail the angle", () => {
  const shallow = computeTemporaryStairwayCheck({ riser_count: 3, riser_height_in: 7, tread_depth_in: 14 });
  assert.ok(near(shallow.angle_deg, Math.atan(7 / 14) * 180 / Math.PI), "26.57 deg");
  assert.equal(shallow.angle_ok, false, "under 30 deg");
  assert.equal(shallow.too_shallow, true, "flagged too shallow");
  const steep = computeTemporaryStairwayCheck({ riser_count: 3, riser_height_in: 12, tread_depth_in: 9 });
  assert.ok(near(steep.angle_deg, Math.atan(12 / 9) * 180 / Math.PI), "53.13 deg");
  assert.equal(steep.angle_ok, false, "over 50 deg");
  assert.equal(steep.too_shallow, false, "steep, not shallow");
});

test("Stairrail required at 4+ risers OR a rise over 30 in (whichever first)", () => {
  const byRisers = computeTemporaryStairwayCheck({ riser_count: 4, riser_height_in: 7, tread_depth_in: 11 });
  assert.equal(byRisers.by_risers, true, "4 risers triggers it");
  assert.equal(byRisers.rail_required, true, "rail required");
  const threeRisers = computeTemporaryStairwayCheck({ riser_count: 3, riser_height_in: 7, tread_depth_in: 11 });
  assert.equal(threeRisers.by_risers, false, "3 risers does not trigger by count");
  assert.equal(threeRisers.rail_required, false, "21 in rise and 3 risers escape both");
  const byHeight = computeTemporaryStairwayCheck({ riser_count: 3, total_rise_in: 31, riser_height_in: 7, tread_depth_in: 11 });
  assert.equal(byHeight.by_height, true, "31 in rise triggers by height even with 3 risers");
  assert.equal(byHeight.rail_required, true, "rail required by the rise alone");
});

test("Uniformity: riser/tread variation must not exceed 1/4 in across the flight", () => {
  const ok = computeTemporaryStairwayCheck({ riser_count: 4, riser_height_in: 7, tread_depth_in: 11, riser_variation_in: 0.25 });
  assert.ok(near(ok.worst_variation_in, 0.25), "0.25 in variation");
  assert.equal(ok.uniform_ok, true, "exactly 1/4 in is acceptable");
  const over = computeTemporaryStairwayCheck({ riser_count: 4, riser_height_in: 7, tread_depth_in: 11, tread_variation_in: 0.3 });
  assert.equal(over.uniform_ok, false, "0.3 in exceeds the 1/4 in limit");
  assert.equal(over.variation_source, "tread depth", "the tread is the worse of the two");
});

test("Stairrail >= 36 in and landing >= 30 in", () => {
  const railShort = computeTemporaryStairwayCheck({ riser_count: 4, riser_height_in: 7, tread_depth_in: 11, stairrail_height_in: 35 });
  assert.equal(railShort.rail_height_ok, false, "35 in is under the 36 in minimum");
  const railOk = computeTemporaryStairwayCheck({ riser_count: 4, riser_height_in: 7, tread_depth_in: 11, stairrail_height_in: 36 });
  assert.equal(railOk.rail_height_ok, true, "36 in meets it");
  const landShort = computeTemporaryStairwayCheck({ riser_count: 4, riser_height_in: 7, tread_depth_in: 11, stairrail_height_in: 36, landing_depth_in: 29 });
  assert.equal(landShort.landing_ok, false, "29 in landing is short of 30 in");
  const landOk = computeTemporaryStairwayCheck({ riser_count: 4, riser_height_in: 7, tread_depth_in: 11, stairrail_height_in: 36, landing_depth_in: 30 });
  assert.equal(landOk.landing_ok, true, "30 in landing meets it");
});

test("A required rail that is not entered fails the screen", () => {
  const r = computeTemporaryStairwayCheck({ riser_count: 4, riser_height_in: 7, tread_depth_in: 11 });
  assert.equal(r.rail_required, true, "4 risers requires a rail");
  assert.equal(r.passes, false, "no stairrail height entered -> cannot pass");
});

test("A non-integer riser count and non-positive step dimensions are refused", () => {
  assert.ok(computeTemporaryStairwayCheck({ riser_count: 3.5, riser_height_in: 7, tread_depth_in: 11 }).error, "non-integer risers refused");
  assert.ok(computeTemporaryStairwayCheck({ riser_count: 4, riser_height_in: 0, tread_depth_in: 11 }).error, "zero riser height refused");
  assert.ok(computeTemporaryStairwayCheck({ riser_count: 4, riser_height_in: 7, tread_depth_in: 0 }).error, "zero tread depth refused");
});
