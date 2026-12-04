// Standby battery runtime: value-pin (calc-lowvoltage.js).
//
// computeStandbyBatteryRuntime: inverse of NFPA 72 secondary-power sizing. From required_Ah =
//   (Is x Hs + Ia x Ma/60) x derate, Hs = (battery_Ah/derate - alarm_Ah) / Is. The aging derate
//   divides nameplate capacity (1.25 per NFPA 72-2022). Only the generic sweeps drove it. Values
//   authored from the sizing inverse, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeStandbyBatteryRuntime as compute } from "../../calc-lowvoltage.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("18 Ah battery, 0.5 A standby, 2.0 A for 5 min alarm, 1.25 derate", () => {
  const r = compute({ battery_ah: 18, standby_current_a: 0.5, alarm_current_a: 2.0, alarm_minutes: 5, derate: 1.25 });
  assert.ok(near(r.alarm_ah, 2.0 * (5 / 60)), "0.1667 Ah alarm reserve");
  assert.ok(near(r.usable_ah, 18 / 1.25), "14.4 Ah usable after derate");
  assert.ok(near(r.standby_hours, (18 / 1.25 - 2.0 * (5 / 60)) / 0.5), "28.47 h");
});

test("The derate divides nameplate: a 1.25 factor leaves 80% usable", () => {
  const r = compute({ battery_ah: 18, standby_current_a: 0.5, alarm_current_a: 0, alarm_minutes: 0, derate: 1.25 });
  assert.ok(near(r.usable_ah, 18 * 0.8), "14.4 Ah");
  assert.ok(near(r.standby_hours, (18 / 1.25) / 0.5), "28.8 h with no alarm reserve");
});

test("Guards: non-positive capacity, derate below 1", () => {
  assert.ok(compute({ battery_ah: 0, standby_current_a: 0.5 }).error, "capacity positive");
  assert.ok(compute({ battery_ah: 18, standby_current_a: 0.5, derate: 0.9 }).error, "derate >= 1");
});
