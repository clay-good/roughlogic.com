// Coordinated level-turn radius and rate (flight dynamics): value-pin (calc-mechanic.js).
//
// computeTurnRadiusBank uses tan(bank) = V^2/(g x radius):
//   V_fps = V_kt x 1852/(0.3048 x 3600) ; radius = V_fps^2/(32.174 x tan(bank))
//   rate_of_turn = (V_fps/radius) / (pi/180) deg/s ; diameter = 2 x radius
// Radius depends ONLY on airspeed and bank; speed enters squared.
// Only the generic sweeps drove it. The kt->fps conversion, g = 32.174, and the V^2/(g tan)
// radius are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeTurnRadiusBank } from "../../calc-mechanic.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

const KT_FPS = 1852 / (0.3048 * 3600);
const G = 32.174;

test("120 kt at 30 deg bank -> 2208 ft radius, 5.25 deg/s", () => {
  const r = computeTurnRadiusBank({ airspeed_kt: 120, bank_angle_deg: 30 });
  const vfps = 120 * KT_FPS;
  const tan = Math.tan(30 * Math.PI / 180);
  assert.ok(near(r.turn_radius_ft, vfps * vfps / (G * tan)), "radius = V_fps^2 / (g tan(bank))");
  assert.ok(near(r.turn_radius_ft, 2208.335732924777));
  assert.ok(near(r.rate_of_turn_deg_s, (vfps / r.turn_radius_ft) / (Math.PI / 180)), "rate = (V/r) in deg/s");
  assert.ok(near(r.rate_of_turn_deg_s, 5.254873884836305));
  assert.ok(near(r.turn_diameter_ft, 2 * r.turn_radius_ft));
});

test("Radius grows with the SQUARE of speed: 2x speed -> 4x radius", () => {
  const slow = computeTurnRadiusBank({ airspeed_kt: 120, bank_angle_deg: 30 });
  const fast = computeTurnRadiusBank({ airspeed_kt: 240, bank_angle_deg: 30 });
  assert.ok(near(fast.turn_radius_ft / slow.turn_radius_ft, 4), "doubling airspeed quadruples the radius");
  assert.ok(near(fast.rate_of_turn_deg_s / slow.rate_of_turn_deg_s, 0.5), "and halves the rate of turn");
});

test("A steeper bank tightens the turn (radius ~ 1/tan)", () => {
  const shallow = computeTurnRadiusBank({ airspeed_kt: 120, bank_angle_deg: 15 });
  const steep = computeTurnRadiusBank({ airspeed_kt: 120, bank_angle_deg: 45 });
  assert.ok(steep.turn_radius_ft < shallow.turn_radius_ft, "more bank, smaller circle");
  assert.ok(near(shallow.turn_radius_ft / steep.turn_radius_ft, Math.tan(45 * Math.PI / 180) / Math.tan(15 * Math.PI / 180)), "radius scales with 1/tan(bank)");
});

test("Guards: non-positive airspeed and a bank outside (0,90)", () => {
  assert.ok(computeTurnRadiusBank({ airspeed_kt: 0, bank_angle_deg: 30 }).error, "zero airspeed refused");
  assert.ok(computeTurnRadiusBank({ airspeed_kt: 120, bank_angle_deg: 0 }).error, "zero bank refused");
  assert.ok(computeTurnRadiusBank({ airspeed_kt: 120, bank_angle_deg: 90 }).error, "90 deg bank refused");
});
