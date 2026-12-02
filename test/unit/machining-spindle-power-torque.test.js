// Spindle cutting power and torque: value-pin (calc-machining.js).
//
// computeSpindlePowerTorque turns material removal rate into power via the
// specific cutting energy: cutting hp = MRR * unit power, motor hp = cutting hp /
// drive efficiency, spindle torque = 5252 * cutting hp / rpm. Only the generic
// bounds sweeps drove it; no test pinned the values. They are the specific-energy
// and power-torque relations, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSpindlePowerTorque } from "../../calc-machining.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const base = { mrr_in3_min: 3.0, unit_power_hp: 1.0, efficiency_pct: 80, rpm: 800 };

test("cutting hp = MRR*unit power, motor hp = cutting/eff, torque = 5252*hp/rpm", () => {
  const r = computeSpindlePowerTorque(base);
  assert.ok(near(r.cutting_hp, 3.0 * 1.0), "cutting hp = MRR x unit power");
  assert.equal(r.cutting_hp, 3.0, "3 hp at the cut");
  assert.ok(near(r.motor_hp, 3.0 / 0.80), "motor hp = cutting / efficiency");
  assert.ok(Math.abs(r.motor_hp - 3.75) < 1e-9, "3.75 hp at the motor");
  assert.ok(near(r.spindle_torque_lbft, (5252 * 3.0) / 800), "torque = 5252 hp/rpm");
  assert.ok(Math.abs(r.spindle_torque_lbft - 19.695) < 0.001, `~19.7 lb-ft, got ${r.spindle_torque_lbft}`);
});

test("Motor hp scales with removal rate; torque scales inversely with speed", () => {
  const b = computeSpindlePowerTorque(base);
  assert.ok(near(computeSpindlePowerTorque({ ...base, mrr_in3_min: 6.0 }).motor_hp, 2 * b.motor_hp), "2x MRR -> 2x motor hp");
  assert.ok(near(computeSpindlePowerTorque({ ...base, rpm: 1600 }).spindle_torque_lbft, b.spindle_torque_lbft / 2), "2x rpm -> half the torque");
  assert.ok(near(computeSpindlePowerTorque({ ...base, rpm: 1600 }).cutting_hp, b.cutting_hp), "power unchanged by speed");
});

test("Lower drive efficiency demands more motor horsepower", () => {
  const eff50 = computeSpindlePowerTorque({ ...base, efficiency_pct: 50 });
  assert.ok(near(eff50.motor_hp, 3.0 / 0.50), "50% efficiency -> 6 hp motor");
  assert.ok(eff50.motor_hp > computeSpindlePowerTorque(base).motor_hp, "lower efficiency, more motor hp");
});

test("Invalid inputs are refused", () => {
  assert.ok(computeSpindlePowerTorque({ ...base, efficiency_pct: 0.8 }).error, "fraction in a percent field");
  assert.ok(computeSpindlePowerTorque({ ...base, mrr_in3_min: 0 }).error, "MRR <= 0");
  assert.ok(computeSpindlePowerTorque({ ...base, efficiency_pct: 120 }).error, "efficiency > 100");
  assert.ok(computeSpindlePowerTorque({ ...base, rpm: 0 }).error, "rpm <= 0");
});
