// Sewage force-main scour velocity: value-pin (calc-drainage.js).
//
// computeSewageForceMainVelocity: V = 0.4085 Q / d^2 (ft/s, Q gpm, d in); largest d holding 2 ft/s =
//   sqrt(0.4085 Q / 2); scours when V >= 2 ft/s. Only the generic sweeps drove it. Values authored from
//   the continuity relation and the Ten States 2 ft/s rule, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSewageForceMainVelocity as compute } from "../../calc-drainage.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("350 gpm in a 4 in main: V = 0.4085 Q / d^2 = 8.94 ft/s, scours", () => {
  const r = compute({ gpm: 350, id_in: 4 });
  assert.ok(near(r.velocity_fps, 0.4085 * 350 / 16), "0.4085 Q / d^2");
  assert.ok(near(r.d_max_scour_in, Math.sqrt(0.4085 * 350 / 2)), "d for exactly 2 ft/s");
  assert.equal(r.scours, true, "8.94 >= 2 ft/s");
});

test("100 gpm in a 6 in main is below 2 ft/s (settles)", () => {
  const r = compute({ gpm: 100, id_in: 6 });
  assert.ok(near(r.velocity_fps, 0.4085 * 100 / 36), "V ~ 1.13 ft/s");
  assert.equal(r.scours, false, "below the 2 ft/s scour threshold");
});

test("Velocity falls as 1/d^2", () => {
  const a = compute({ gpm: 350, id_in: 4 });
  const b = compute({ gpm: 350, id_in: 8 }); // double the diameter
  assert.ok(near(b.velocity_fps, a.velocity_fps / 4), "double d -> quarter V");
});

test("Guards: non-positive flow or diameter", () => {
  assert.ok(compute({ gpm: 0, id_in: 4 }).error, "zero flow");
  assert.ok(compute({ gpm: 350, id_in: 0 }).error, "zero diameter");
});
