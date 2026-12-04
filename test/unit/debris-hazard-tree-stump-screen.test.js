// FEMA hazardous tree, hanger, and stump screen: value-pin (calc-debris.js).
//
// computeHazardTreeStumpScreen: FEMA-325 Chapter 3 / Appendix G. A tree is hazardous when disaster-caused
//   AND >= 6 in DBH AND at least one of (crown > 50%, split trunk, fallen in a public-use area, lean > 30
//   degrees = arctan(offset/height)); a hanger needs > 2 in at the break over a public-use area; a stump is
//   extracted when >= 50% root ball exposed, > 24 in, on public property. Stump volume uses the DAP9523.11
//   conversion: root ball 3.6 x diameter, 31 in deep, 24 in stump length, 36^3 in^3/cy. Expected values
//   authored from the published criteria and conversion, not read from the code. Only the generic sweeps
//   drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeHazardTreeStumpScreen as compute } from "../../calc-debris.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const CUBIC_IN_PER_CY = 36 ** 3;

test("30 in DBH, fallen in a public-use area, 36 in stump 70% exposed", () => {
  const r = compute({ disaster_threat: "yes", dbh_in: 30, crown_damage_pct: 0, split_trunk: "no", fallen_in_public_use: "yes", lean_offset_ft: 0, lean_height_ft: 8, root_ball_exposed_pct: 70, hanger_dia_in: 0, hanger_over_public_use: "no", stump_dia_in: 36, stump_on_public_property: "yes" });
  assert.equal(r.criteria_met_count, 1, "only the fallen-in-public-use criterion is met");
  assert.equal(r.tree_eligible, true, "disaster-caused, >= 6 in DBH, one criterion");
  assert.equal(r.stump_eligible, true, ">= 50% root ball, > 24 in, public property");
  const stump = 36 ** 2 * (Math.PI / 4) * 24 / CUBIC_IN_PER_CY;
  const rootBall = (3.6 * 36) ** 2 * (Math.PI / 4) * 31 / CUBIC_IN_PER_CY;
  assert.ok(near(r.stump_volume_cy, stump), "diameter^2 pi/4 x 24 in");
  assert.ok(near(r.root_ball_volume_cy, rootBall), "(3.6 d)^2 pi/4 x 31 in");
  assert.ok(near(r.extraction_volume_cy, stump + rootBall), "stump + root ball");
  assert.ok(near(r.fill_volume_cy, stump + rootBall), "fill equals the extraction volume");
});

test("lean is the arctangent of offset over height; 6 ft over 8 ft is 36.9 degrees (> 30)", () => {
  const r = compute({ disaster_threat: "yes", dbh_in: 12, lean_offset_ft: 6, lean_height_ft: 8, root_ball_exposed_pct: 20, stump_dia_in: 10, stump_on_property: "yes" });
  assert.ok(near(r.lean_deg, Math.atan(6 / 8) * 180 / Math.PI), "36.87 degrees");
  assert.equal(r.lean_ok, true, "over the 30 degree criterion");
});

test("a tree under 6 in DBH is not hazardous whatever else is true", () => {
  const r = compute({ disaster_threat: "yes", dbh_in: 4, crown_damage_pct: 90, fallen_in_public_use: "yes", lean_height_ft: 8, stump_dia_in: 10 });
  assert.equal(r.dbh_ok, false);
  assert.equal(r.tree_eligible, false);
});
