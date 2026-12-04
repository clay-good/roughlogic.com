// Traction roping ratio: value-pin (calc-elevator.js).
//
// computeTractionRopingRatio: rope speed = ratio x car speed; sheave rpm = rope speed x 12 /
//   (pi d); sheave torque = (unbalanced / ratio) x radius (dividing by the ratio is the trap);
//   tension per rope = suspended / (ratio x ropes); power = unbalanced x car speed / 33000.
//   Authored from the block-and-tackle kinematics, not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeTractionRopingRatio as compute } from "../../calc-elevator.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("2:1 roping, 200 fpm car, 24 in sheave, 1350 lb unbalanced, 8000 lb suspended, 5 ropes", () => {
  const r = compute({ roping_ratio: 2, car_speed_fpm: 200, sheave_diameter_in: 24, unbalanced_load_lb: 1350, suspended_load_lb: 8000, rope_count: 5, machine_rated_torque_ftlb: 2000, alternative_roping_ratio: 1 });
  const radius = 24 / 2 / 12;
  assert.ok(near(r.rope_speed_fpm, 2 * 200), "ratio x car speed = 400 fpm");
  assert.ok(near(r.sheave_rpm, 400 * 12 / (Math.PI * 24)), "rope speed x 12 / (pi d) ~ 63.66 rpm");
  assert.ok(near(r.sheave_torque_ftlb, (1350 / 2) * radius), "(unbalanced / ratio) x radius = 675 ft-lb");
  assert.ok(near(r.tension_per_rope_lb, 8000 / (2 * 5)), "suspended / (ratio x ropes) = 800 lb");
  assert.ok(near(r.power_hp, 1350 * 200 / 33000), "unbalanced x speed / 33000 ~ 8.18 hp");
  assert.equal(r.torque_ok, true, "2000 ft-lb covers the 675 ft-lb demand");
});

test("1:1 roping takes the full torque (no ratio division)", () => {
  const r = compute({ roping_ratio: 1, car_speed_fpm: 200, sheave_diameter_in: 24, unbalanced_load_lb: 1350, suspended_load_lb: 8000, rope_count: 5, machine_rated_torque_ftlb: 2000, alternative_roping_ratio: 2 });
  assert.ok(near(r.sheave_torque_ftlb, 1350 * (24 / 2 / 12)), "1350 x 1.0 = 1350 ft-lb, twice the 2:1 case");
});
