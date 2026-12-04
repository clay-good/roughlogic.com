// Battery peak shaving: value-pin (calc-solar.js).
//
// computeBatteryPeakShaving: usable = nameplate x DoD; sustainable shave = usable / event duration;
//   actual shave = min(target, sustainable); annual savings = actual x $/kW-month x 12. Definitional
//   demand-charge arithmetic, authored from the method, not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeBatteryPeakShaving as compute } from "../../calc-solar.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("100 kWh, 90% DoD, 2 h event, 30 kW target at $15/kW-mo: target governs", () => {
  const r = compute({ nameplate_kwh: 100, dod: 0.9, event_duration_h: 2, target_shave_kw: 30, demand_per_kw_mo: 15 });
  assert.ok(near(r.usable_kwh, 90), "100 x 0.90 = 90 kWh");
  assert.ok(near(r.sustainable_kw, 45), "90 / 2 = 45 kW sustainable");
  assert.ok(near(r.actual_shave_kw, 30), "min(30, 45) = 30 kW");
  assert.ok(near(r.annual_savings, 5400), "30 x 15 x 12 = $5,400");
  assert.equal(r.energy_limited, false);
});

test("A longer 4 h event makes the battery energy-limited", () => {
  const r = compute({ nameplate_kwh: 100, dod: 0.9, event_duration_h: 4, target_shave_kw: 30, demand_per_kw_mo: 15 });
  assert.ok(near(r.sustainable_kw, 22.5), "90 / 4 = 22.5 kW");
  assert.ok(near(r.actual_shave_kw, 22.5), "min(30, 22.5) = 22.5 kW");
  assert.ok(near(r.annual_savings, 4050), "22.5 x 15 x 12 = $4,050");
  assert.equal(r.energy_limited, true);
});

test("Guards: nonpositive duration, nonpositive demand charge", () => {
  assert.ok(compute({ nameplate_kwh: 100, dod: 0.9, event_duration_h: 0, target_shave_kw: 30, demand_per_kw_mo: 15 }).error, "duration > 0");
  assert.ok(compute({ nameplate_kwh: 100, dod: 0.9, event_duration_h: 2, target_shave_kw: 30, demand_per_kw_mo: 0 }).error, "demand > 0");
});
