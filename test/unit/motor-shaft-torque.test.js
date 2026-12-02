// Motor shaft torque <-> horsepower: value-pin (calc-motor.js).
//
// computeMotorShaftTorque is the rotational-power identity T = 5252*HP/RPM
// (5252 = 33,000 ft-lb/min per HP divided by 2*pi), equivalently
// HP = T*RPM/5252. Supply exactly one of HP or torque; it solves the other.
// Only the generic bounds sweeps drove it; no test pinned the values. They are
// the power identity, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeMotorShaftTorque } from "../../calc-motor.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("From HP: torque T = 5252*HP/RPM", () => {
  const r = computeMotorShaftTorque({ rpm: 1750, hp: 10 });
  assert.ok(near(r.torque_lbft, 5252 * 10 / 1750), "T = 5252 HP/RPM");
  assert.ok(Math.abs(r.torque_lbft - 30.01) < 0.01, `~30.0 lb-ft, got ${r.torque_lbft}`);
  assert.equal(r.hp, 10, "HP echoed");
});

test("From torque: HP = T*RPM/5252, the inverse of the same identity", () => {
  const r = computeMotorShaftTorque({ rpm: 1750, torque_lbft: 30 });
  assert.ok(near(r.hp, 30 * 1750 / 5252), "HP = T RPM/5252");
  assert.equal(r.torque_lbft, 30, "torque echoed");
  // Round-trip: the HP it returns reproduces the torque.
  const back = computeMotorShaftTorque({ rpm: 1750, hp: r.hp });
  assert.ok(near(back.torque_lbft, 30), "round-trip T -> HP -> T");
});

test("Torque is inverse in speed at fixed HP (half the rpm, double the torque)", () => {
  const a = computeMotorShaftTorque({ rpm: 1750, hp: 10 });
  const b = computeMotorShaftTorque({ rpm: 875, hp: 10 });
  assert.ok(near(b.torque_lbft, 2 * a.torque_lbft), "half rpm -> double torque");
});

test("Exactly one of HP or torque is required", () => {
  assert.ok(computeMotorShaftTorque({ rpm: 1750, hp: 10, torque_lbft: 30 }).error, "both supplied");
  assert.ok(computeMotorShaftTorque({ rpm: 1750 }).error, "neither supplied");
});

test("Invalid inputs are refused", () => {
  assert.ok(computeMotorShaftTorque({ rpm: 0, hp: 10 }).error, "rpm <= 0");
  assert.ok(computeMotorShaftTorque({ rpm: 1750, hp: 0 }).error, "HP <= 0");
  assert.ok(computeMotorShaftTorque({ rpm: 1750, torque_lbft: 0 }).error, "torque <= 0");
});
