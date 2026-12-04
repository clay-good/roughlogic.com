// Hydrant spacing/count (IFC appendix): value-pin (calc-firesprinkler.js).
//
// computeHydrantSpacingCount: by-flow = ceil(required/credited); by-frontage = ceil(frontage/avg) + 1;
//   governing = max; actual spacing = frontage/(count - 1); worst distance = half that. Authored from
//   the two independent IFC requirements, not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeHydrantSpacingCount as compute } from "../../calc-firesprinkler.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("3000 gpm / 1000 each, 1200 ft frontage, 400 ft spacing, 225 ft max: spacing governs", () => {
  const r = compute({ required_flow_gpm: 3000, credited_flow_per_hydrant_gpm: 1000, frontage_ft: 1200, average_spacing_ft: 400, max_distance_ft: 225 });
  assert.equal(r.hydrants_by_flow, 3, "ceil(3000/1000)");
  assert.equal(r.hydrants_by_frontage, 4, "ceil(1200/400) + 1");
  assert.equal(r.governing_count, 4, "max(3, 4)");
  assert.ok(near(r.actual_spacing_ft, 400), "1200/(4-1)");
  assert.ok(near(r.worst_distance_ft, 200), "half the spacing");
  assert.equal(r.passes, true, "200 <= 225");
  assert.match(r.governing, /spacing rule/);
});

test("Guards: nonpositive required flow, nonpositive max distance", () => {
  assert.ok(compute({ required_flow_gpm: 0, credited_flow_per_hydrant_gpm: 1000, frontage_ft: 1200, average_spacing_ft: 400, max_distance_ft: 225 }).error, "flow > 0");
  assert.ok(compute({ required_flow_gpm: 3000, credited_flow_per_hydrant_gpm: 1000, frontage_ft: 1200, average_spacing_ft: 400, max_distance_ft: 0 }).error, "max distance > 0");
});
