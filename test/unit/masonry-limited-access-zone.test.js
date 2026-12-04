// Masonry limited access zone (OSHA 29 CFR 1926.706): value-pin (calc-masonry.js).
//
// computeMasonryLimitedAccessZone: required zone width = finished wall height + 4 ft, running the full
//   length; bracing is required above 8 ft. Only the generic sweeps drove it. Values authored from
//   1926.706, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeMasonryLimitedAccessZone as compute } from "../../calc-masonry.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("12 ft wall, 60 ft long, 8 ft zone provided", () => {
  const r = compute({ wall_height_ft: 12, wall_length_ft: 60, zone_width_provided_ft: 8, zone_runs_full_length: "yes", zone_on_unscaffolded_side: "yes", established_before_start: "yes", bracing_in_place: "no" });
  assert.ok(near(r.required_zone_width_ft, 12 + 4), "height + 4 ft = 16 ft");
  assert.ok(near(r.zone_area_sf, 16 * 60), "960 sq ft, entire length");
  assert.ok(near(r.zone_width_shortfall_ft, 16 - 8), "8 ft short");
  assert.equal(r.width_ok, false);
  assert.equal(r.bracing_required, true, "over 8 ft");
});

test("Width scales with the finished height, not today's height", () => {
  const short = compute({ wall_height_ft: 8, wall_length_ft: 60, zone_width_provided_ft: 12 });
  const tall = compute({ wall_height_ft: 12, wall_length_ft: 60, zone_width_provided_ft: 12 });
  assert.ok(near(tall.required_zone_width_ft - short.required_zone_width_ft, 4), "each extra foot of wall adds a foot of zone");
});

test("At 8 ft or under, bracing is not triggered by height", () => {
  const r = compute({ wall_height_ft: 8, wall_length_ft: 60, zone_width_provided_ft: 12 });
  assert.equal(r.bracing_required, false, "8 ft is not over 8 ft");
});

test("Guards: non-positive height, length", () => {
  assert.ok(compute({ wall_height_ft: 0, wall_length_ft: 60, zone_width_provided_ft: 8 }).error, "zero height");
  assert.ok(compute({ wall_height_ft: 12, wall_length_ft: 0, zone_width_provided_ft: 8 }).error, "zero length");
});
