// Swing fall geometry: value-pin (calc-cross.js).
//
// computeSwingFallGeometry: pendulum fall off an offset anchor. swing angle = asin(X/L); drop
//   before the line goes vertical = L - sqrt(L^2 - X^2) = L(1 - cos theta); speed at the bottom =
//   sqrt(2 g h) with g = 32.174; arc = L theta; total clearance = base + drop. Only the generic
//   sweeps drove it. Values authored from the geometry, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSwingFallGeometry as compute } from "../../calc-cross.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("10 ft offset, anchor 20 ft above the attachment, 18.5 ft base clearance", () => {
  const r = compute({ horizontal_offset_ft: 10, anchor_height_ft: 20, base_required_clearance_ft: 18.5 });
  assert.ok(near(r.swing_angle_deg, Math.asin(10 / 20) * 180 / Math.PI), "30 deg");
  assert.ok(near(r.swing_drop_ft, 20 - Math.sqrt(20 * 20 - 10 * 10)), "2.68 ft added free fall");
  assert.ok(near(r.impact_speed_fps, Math.sqrt(2 * 32.174 * (20 - Math.sqrt(300)))), "13.13 ft/s sideways");
  assert.ok(near(r.impact_speed_mph, r.impact_speed_fps * (15 / 22)), "8.95 mph");
  assert.ok(near(r.arc_length_ft, 20 * Math.asin(10 / 20)), "10.47 ft arc");
  assert.ok(near(r.total_required_clearance_ft, 18.5 + r.swing_drop_ft), "21.18 ft total");
});

test("The drop is added free fall the vertical clearance never counted", () => {
  const r = compute({ horizontal_offset_ft: 10, anchor_height_ft: 20, base_required_clearance_ft: 18.5 });
  assert.ok(near(r.total_required_clearance_ft - 18.5, r.swing_drop_ft), "total exceeds base by the swing drop");
  assert.equal(r.over_30_deg, false, "exactly 30 deg is at the limit, not past it");
});

test("Guards: worker under the anchor, offset exceeds anchor height", () => {
  assert.ok(compute({ horizontal_offset_ft: 0, anchor_height_ft: 20 }).error, "offset positive");
  assert.ok(compute({ horizontal_offset_ft: 25, anchor_height_ft: 20 }).error, "offset below anchor height");
});
