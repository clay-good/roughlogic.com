// spec-v2029 battery-charge-time, authored from the amp-hour balance, not the code.
import { test } from "node:test";
import assert from "node:assert/strict";
import { computeBatteryChargeTime } from "../../calc-mechanic.js";

test("battery-charge-time: amp-hours to replace over charger amps x efficiency", () => {
  // 100 Ah from 50% to 100%: 50 Ah back; at 85% the charger supplies 50 / 0.85 = 58.82 Ah; at 10 A, 5.88 h.
  const r = computeBatteryChargeTime({});
  assert.equal(r.ah_to_replace, 50);
  assert.ok(Math.abs(r.ah_from_charger - 50 / 0.85) < 1e-12);
  assert.ok(Math.abs(r.charge_hours - 50 / 0.85 / 10) < 1e-12);
  // At 100% efficiency the time is just Ah / A.
  assert.equal(computeBatteryChargeTime({ efficiency_pct: 100 }).charge_hours, 5);
  // Doubling the charger halves the time.
  assert.ok(Math.abs(computeBatteryChargeTime({ charger_amps: 20 }).charge_hours * 2 - r.charge_hours) < 1e-12);
});
