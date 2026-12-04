// EV charge time: value-pin (calc-solar.js).
//
// computeEvChargeTime: energy needed = capacity x (target - start)/100; charge power = min(EVSE,
//   onboard charger); power into the battery = charge power x efficiency; time = energy / power into
//   the battery. The onboard charger usually governs AC Level 2. Authored from the method, not the
//   code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeEvChargeTime as compute } from "../../calc-solar.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("60 kWh pack 20->80%, 11.5 kW EVSE, 7.7 kW onboard, 88% eff: onboard governs", () => {
  const r = compute({ battery_capacity_kwh: 60, start_soc_pct: 20, target_soc_pct: 80, evse_power_kw: 11.5, onboard_charger_kw: 7.7, efficiency_pct: 88 });
  assert.ok(near(r.energy_needed_kwh, 36), "60 x 0.60 = 36 kWh");
  assert.ok(near(r.charge_power_kw, 7.7), "min(11.5, 7.7) = 7.7 kW");
  assert.ok(near(r.power_to_battery_kw, 7.7 * 0.88), "7.7 x 0.88 = 6.776 kW into the pack");
  assert.ok(near(r.time_hr, 36 / (7.7 * 0.88)), "36 / 6.776 = 5.313 h");
  assert.equal(r.onboard_limited, true);
});

test("No onboard cap lets the EVSE govern", () => {
  const r = compute({ battery_capacity_kwh: 60, start_soc_pct: 20, target_soc_pct: 80, evse_power_kw: 11.5, onboard_charger_kw: 0, efficiency_pct: 88 });
  assert.ok(near(r.charge_power_kw, 11.5), "0 onboard -> EVSE governs");
  assert.equal(r.onboard_limited, false);
});

test("Guards: nonpositive EVSE, fraction in the percent field", () => {
  assert.ok(compute({ battery_capacity_kwh: 60, start_soc_pct: 20, target_soc_pct: 80, evse_power_kw: 0 }).error, "EVSE > 0");
  assert.ok(compute({ battery_capacity_kwh: 60, start_soc_pct: 20, target_soc_pct: 80, evse_power_kw: 11.5, efficiency_pct: 0.88 }).error, "percent not fraction");
});
