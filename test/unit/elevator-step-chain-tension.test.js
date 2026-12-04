// Escalator step-chain tension: value-pin (calc-elevator.js).
//
// computeStepChainTension: gravity component = W sin(theta), friction = W cos(theta) mu,
//   tension = sum; per chain = tension / count; power = tension x speed / 33000; descending
//   brake = max(0, gravity - friction) (friction aids the brake). Authored from the incline
//   statics, not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeStepChainTension as compute } from "../../calc-elevator.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("10000 lb load, 30 deg incline, mu 0.03, 100 fpm, 2 chains", () => {
  const r = compute({ total_load_lb: 10000, incline_deg: 30, friction_coefficient: 0.03, chain_speed_fpm: 100, chain_count: 2 });
  const th = 30 * Math.PI / 180;
  const grav = 10000 * Math.sin(th), fric = 10000 * Math.cos(th) * 0.03;
  assert.ok(near(r.gravity_lb, grav), "W sin30 = 5000 lb");
  assert.ok(near(r.friction_lb, fric), "W cos30 x 0.03 ~ 259.8 lb");
  assert.ok(near(r.tension_lb, grav + fric), "~ 5259.8 lb");
  assert.ok(near(r.per_chain_lb, (grav + fric) / 2));
  assert.ok(near(r.power_hp, (grav + fric) * 100 / 33000), "tension x speed / 33000 ~ 15.9 hp");
  assert.ok(near(r.descending_brake_lb, grav - fric), "friction aids the brake: gravity - friction");
});

test("a 6 deg moving walk is still mostly lifting, not friction", () => {
  const r = compute({ total_load_lb: 10000, incline_deg: 6, friction_coefficient: 0.03, chain_speed_fpm: 100, chain_count: 2 });
  assert.ok(r.gravity_lb > r.friction_lb, "even 6 deg: gravity term dominates");
});
