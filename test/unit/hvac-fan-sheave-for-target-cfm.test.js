// Fan sheave change for a target airflow (fan laws): value-pin (calc-hvac.js).
//
// computeFanSheaveForTargetCfm: ratio = target/current cfm; required_fan_rpm = current x ratio;
//   new_drive_sheave = current x ratio; driven_sheave = motor_rpm x drive / current_rpm;
//   new_bhp = bhp x ratio^3; new_sp = sp x ratio^2 (airflow ~ rpm, power ~ rpm^3, sp ~ rpm^2).
// Only the generic sweeps drove it. The three fan laws and the sheave-diameter geometry are
// authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeFanSheaveForTargetCfm } from "../../calc-hvac.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("8000 -> 9600 cfm (ratio 1.2) at 700 fan rpm, 4.0 in drive sheave", () => {
  const r = computeFanSheaveForTargetCfm({ current_cfm: 8000, target_cfm: 9600, current_fan_rpm: 700, motor_rpm: 1750, drive_sheave_in: 4.0, current_bhp: 3.0, motor_hp: 5, current_sp_inwg: 1.5 });
  assert.ok(near(r.ratio, 9600 / 8000), "ratio = target / current cfm");
  assert.equal(r.ratio, 1.2);
  assert.ok(near(r.required_fan_rpm, 700 * 1.2), "fan rpm scales one-for-one with airflow");
  assert.equal(r.required_fan_rpm, 840);
  assert.ok(near(r.new_drive_sheave_in, 4.0 * 1.2), "drive sheave scales with the ratio");
  assert.ok(near(r.new_drive_sheave_in, 4.8));
  assert.ok(near(r.driven_sheave_in, 1750 * 4.0 / 700), "driven sheave from the current drive ratio");
  assert.equal(r.driven_sheave_in, 10);
  assert.ok(near(r.new_bhp, 3.0 * Math.pow(1.2, 3)), "brake HP follows the CUBE of the ratio");
  assert.ok(near(r.new_bhp, 5.184));
  assert.ok(near(r.new_sp_inwg, 1.5 * 1.2 * 1.2), "static pressure follows the SQUARE");
  assert.ok(near(r.new_sp_inwg, 2.16));
});

test("A 20% airflow bump is a 73% horsepower bump (cube law) and overloads a 5 hp motor", () => {
  const r = computeFanSheaveForTargetCfm({ current_cfm: 8000, target_cfm: 9600, current_fan_rpm: 700, motor_rpm: 1750, drive_sheave_in: 4.0, current_bhp: 3.0, motor_hp: 5, current_sp_inwg: 1.5 });
  assert.ok(near(r.bhp_increase_pct, (Math.pow(1.2, 3) - 1) * 100), "bhp increase = (ratio^3 - 1) x 100");
  assert.ok(near(r.bhp_increase_pct, 72.8));
  assert.equal(r.motor_overloaded, true, "5.184 bhp exceeds the 5 hp motor");
});

test("Lowering the airflow (ratio < 1) cuts horsepower by the cube", () => {
  const r = computeFanSheaveForTargetCfm({ current_cfm: 8000, target_cfm: 4000, current_fan_rpm: 700, motor_rpm: 1750, drive_sheave_in: 4.0, current_bhp: 3.0, motor_hp: 5 });
  assert.equal(r.ratio, 0.5);
  assert.ok(near(r.new_bhp, 3.0 * Math.pow(0.5, 3)), "half the airflow, one-eighth the horsepower");
  assert.equal(r.motor_overloaded, false);
});

test("Guards: non-positive current/target cfm, fan rpm, or drive sheave", () => {
  assert.ok(computeFanSheaveForTargetCfm({ current_cfm: 0, target_cfm: 9600, current_fan_rpm: 700, drive_sheave_in: 4 }).error, "zero current cfm refused");
  assert.ok(computeFanSheaveForTargetCfm({ current_cfm: 8000, target_cfm: 0, current_fan_rpm: 700, drive_sheave_in: 4 }).error, "zero target cfm refused");
  assert.ok(computeFanSheaveForTargetCfm({ current_cfm: 8000, target_cfm: 9600, current_fan_rpm: 700, drive_sheave_in: 0 }).error, "zero drive sheave refused");
});
