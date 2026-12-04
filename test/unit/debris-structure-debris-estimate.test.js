// FEMA structure debris estimate: value-pin (calc-debris.js).
//
// computeStructureDebrisEstimate: FEMA 329 single-family = L x W x stories x 0.20 cy/sqft, with the
//   vegetation multiplier (none/light/medium/heavy = 1.0/1.1/1.3/1.5) applied to the FIRST STORY only;
//   fixed volumes for mobile homes and flooded contents; general building = L x W x H x 0.33 / 27.
//   Expected values authored from the published formula, not read from the code. Only the generic sweeps
//   drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeStructureDebrisEstimate as compute } from "../../calc-debris.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("FEMA's 2,000 sqft single-story house under medium canopy is 520 cy", () => {
  const r = compute({ structure_type: "single_family", structure_count: 1, length_ft: 40, width_ft: 50, stories: 1, vegetation: "medium", wood_type: "hardwood" });
  assert.ok(near(r.structural_cy, 40 * 50 * 1 * 0.20), "400 cy structure");
  assert.ok(near(r.vegetative_cy, 40 * 50 * 0.20 * (1.3 - 1)), "120 cy vegetation (VCM-1 on the first story)");
  assert.ok(near(r.per_structure_cy, 520), "520 cy total, FEMA's table value");
  assert.ok(near(r.cd_tons, 400 / 2), "C&D 2 cy/ton");
  assert.ok(near(r.woody_tons, 120 / 4), "hardwood 4 cy/ton");
});

test("a two-story house applies the vegetation multiplier to the first story only", () => {
  const r = compute({ structure_type: "single_family", structure_count: 1, length_ft: 40, width_ft: 50, stories: 2, vegetation: "medium", wood_type: "hardwood" });
  assert.ok(near(r.structural_cy, 40 * 50 * 2 * 0.20), "800 cy structure");
  assert.ok(near(r.vegetative_cy, 40 * 50 * 0.20 * (1.3 - 1)), "still 120 cy vegetation, not doubled");
  assert.ok(near(r.per_structure_cy, 920));
  assert.ok(near(r.naive_whole_house_cy, 800 * 1.3), "1040 cy if the VCM wrongly hit the whole house");
  assert.ok(near(r.naive_overstatement_pct, 100 * (1040 - 920) / 920), "13.04% overstatement");
  assert.equal(r.multi_story_trap, true);
});

test("a single-wide mobile home is a fixed 290 cy", () => {
  const r = compute({ structure_type: "mobile_single", structure_count: 1 });
  assert.ok(near(r.per_structure_cy, 290));
});
