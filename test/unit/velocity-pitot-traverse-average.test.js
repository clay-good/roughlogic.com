// Pitot traverse average (velocity averaging, ASHRAE/NEBB): value-pin (calc-velocity.js).
//
// computePitotTraverseAverage: convert each point's velocity pressure to a velocity V = 4005 sqrt(VP)
//   (standard air) and average the VELOCITIES; CFM = avg velocity x area. Averaging the VPs first and
//   taking one root reads high because sqrt is concave. Authored from the pitot relation, not the code.
//   Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computePitotTraverseAverage as compute } from "../../calc-velocity.js";

const near = (a, b, tol = 1e-4) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("four equal-area points, standard air, 12x12 in duct", () => {
  const vp = [0.04, 0.09, 0.16, 0.25];
  const r = compute({ vp_readings: vp, w_in: 12, h_in: 12, air_density_lb_ft3: 0.075 });
  assert.equal(r.velocity_constant, 4005, "V = 4005 sqrt(VP) for standard air");
  const vel = vp.map((x) => 4005 * Math.sqrt(x));
  const vavg = vel.reduce((a, b) => a + b, 0) / 4;
  assert.ok(near(r.v_avg_fpm, vavg), "average of the velocities ~1401.75 fpm");
  assert.ok(near(r.area_ft2, 1), "12x12 / 144");
  assert.ok(near(r.cfm, vavg * 1), "velocity x area");
});

test("averaging VPs first always over-reads (concave sqrt)", () => {
  const vp = [0.04, 0.09, 0.16, 0.25];
  const r = compute({ vp_readings: vp, w_in: 12, h_in: 12, air_density_lb_ft3: 0.075 });
  const vpm = vp.reduce((a, b) => a + b, 0) / 4;
  assert.ok(near(r.v_vp_average_fpm, 4005 * Math.sqrt(vpm)), "single-root shortcut");
  assert.ok(r.overread_pct > 0, "~4.98% high");
  assert.ok(near(r.overread_pct, (4005 * Math.sqrt(vpm) / r.v_avg_fpm - 1) * 100));
});

test("a dead point (0 in w.c.) stays in the average (MSHA traverse)", () => {
  const r = compute({ vp_readings: [0, 0.09, 0.16, 0.25], w_in: 12, h_in: 12, air_density_lb_ft3: 0.075 });
  assert.equal(r.point_count, 4, "the zero reading is not dropped");
  const vel = [0, 0.09, 0.16, 0.25].map((x) => 4005 * Math.sqrt(x));
  assert.ok(near(r.v_avg_fpm, vel.reduce((a, b) => a + b, 0) / 4));
});
