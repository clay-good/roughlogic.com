// Trapezoidal channel flow (Manning): value-pin (calc-plumbing.js).
//
// computeTrapezoidalChannelFlow: area = (b + z y) y; wetted perimeter = b + 2 y sqrt(1 + z^2);
//   R = area / perimeter; V = (1.486/n) R^(2/3) sqrt(S); Q = A V; top width = b + 2 z y; hydraulic
//   depth = area / top width; Fr = V / sqrt(g D), g = 32.174. Only the generic sweeps drove it. The
//   trapezoid geometry and Manning's velocity are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeTrapezoidalChannelFlow } from "../../calc-plumbing.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("b=4 ft, z=2, y=3 ft, n=0.03, S=0.001", () => {
  const r = computeTrapezoidalChannelFlow({ bottom_width_ft: 4, side_slope_z: 2, depth_ft: 3, n: 0.03, s_slope: 0.001 });
  const area = (4 + 2 * 3) * 3;
  const wp = 4 + 2 * 3 * Math.sqrt(1 + 2 * 2);
  const R = area / wp;
  const V = (1.486 / 0.03) * Math.pow(R, 2 / 3) * Math.sqrt(0.001);
  assert.ok(near(r.area_sf, area), "area = (b + z y) y");
  assert.ok(near(r.wetted_perim_ft, wp), "wetted perimeter");
  assert.ok(near(r.hyd_radius_ft, R), "R = area / perimeter");
  assert.ok(near(r.velocity_fps, V), "Manning velocity");
  assert.ok(near(r.flow_cfs, area * V), "Q = A V");
  assert.ok(near(r.top_width_ft, 4 + 2 * 2 * 3), "top width = b + 2 z y");
  assert.ok(near(r.hyd_depth_ft, area / (4 + 2 * 2 * 3)), "hydraulic depth");
  assert.ok(near(r.froude, V / Math.sqrt(32.174 * (area / 16))), "Fr = V / sqrt(g D)");
});

test("A V-ditch (zero bottom width) still has a cross-section", () => {
  const r = computeTrapezoidalChannelFlow({ bottom_width_ft: 0, side_slope_z: 2, depth_ft: 3, n: 0.03, s_slope: 0.001 });
  assert.ok(near(r.area_sf, 2 * 3 * 3), "area = z y^2");
  assert.ok(r.flow_cfs > 0);
});

test("Guards: no section (b=0,z=0), non-positive depth/n/slope", () => {
  assert.ok(computeTrapezoidalChannelFlow({ bottom_width_ft: 0, side_slope_z: 0, depth_ft: 3, n: 0.03, s_slope: 0.001 }).error, "no section refused");
  assert.ok(computeTrapezoidalChannelFlow({ bottom_width_ft: 4, side_slope_z: 2, depth_ft: 0, n: 0.03, s_slope: 0.001 }).error, "zero depth refused");
  assert.ok(computeTrapezoidalChannelFlow({ bottom_width_ft: 4, side_slope_z: 2, depth_ft: 3, n: 0.03, s_slope: 0 }).error, "zero slope refused");
});
