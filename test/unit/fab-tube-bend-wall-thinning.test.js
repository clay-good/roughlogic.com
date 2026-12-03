// Tube-bend wall thinning: value-pin (calc-fab.js).
//
// computeTubeBendWallThinning: neutral axis at the centerline, so wall after = wall x CLR / (CLR +
//   OD/2); thinning% = (1 - CLR/(CLR + OD/2)) x 100; bend ratio = CLR/OD; D/t = OD/wall; arc = CLR x
//   angle x pi/180. Thinning depends only on the radius ratio, not material or angle. Only the generic
//   sweeps drove it. The geometry is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeTubeBendWallThinning as compute } from "../../calc-fab.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("2.0 OD, 0.120 wall, 3.0 CLR, 90 deg -> 1.5D, D/t 16.7, 0.090 in wall (25% thin), 4.712 arc", () => {
  const r = compute({ od_in: 2.0, wall_in: 0.120, clr_in: 3.0, bend_angle_deg: 90 });
  assert.ok(near(r.bend_ratio, 3.0 / 2.0), "CLR/OD = 1.5D");
  assert.ok(near(r.d_over_t, 2.0 / 0.120), "OD/wall = 16.67");
  assert.ok(near(r.wall_after_in, 0.120 * 3.0 / (3.0 + 2.0 / 2)), "wall x CLR/(CLR+OD/2) = 0.090 in");
  assert.ok(near(r.thinning_pct, (1 - 3.0 / (3.0 + 1.0)) * 100), "25% thinner");
  assert.ok(near(r.arc_length_in, 3.0 * 90 * Math.PI / 180), "CLR x angle x pi/180 = 4.712 in");
});

test("Opening the radius to 6 in thins the same tube far less (14.3%), independent of angle", () => {
  const r = compute({ od_in: 2.0, wall_in: 0.120, clr_in: 6.0, bend_angle_deg: 45 });
  assert.ok(near(r.wall_after_in, 0.120 * 6.0 / (6.0 + 1.0)), "0.10286 in");
  assert.ok(near(r.thinning_pct, (1 - 6.0 / 7.0) * 100), "14.29% thinner, same as at 90 deg");
});

test("Guards: wall below tube radius, CLR above tube radius, angle in (0,360]", () => {
  assert.ok(compute({ od_in: 2.0, wall_in: 1.5, clr_in: 3.0, bend_angle_deg: 90 }).error, "wall >= radius refused");
  assert.ok(compute({ od_in: 2.0, wall_in: 0.120, clr_in: 0.5, bend_angle_deg: 90 }).error, "CLR <= tube radius refused");
  assert.ok(compute({ od_in: 2.0, wall_in: 0.120, clr_in: 3.0, bend_angle_deg: 0 }).error, "zero angle refused");
  assert.ok(compute({ od_in: 2.0, wall_in: 0.120, clr_in: 3.0, bend_angle_deg: 400 }).error, "angle > 360 refused");
});
