// ASME Section I safety-valve capacity: value-pin (calc-steamplant.js).
//
// computeSafetyValveCapacity: the required relief is the greater of the plate rating and what the fuel input can
//   make (fuel x efficiency / enthalpy rise). Installed = sum of stamped capacities. ASME Sec. I PG-67.3: the
//   lowest set pressure must be <= MAWP, any additional valve <= MAWP + 3%, and the spread <= 10% of the highest
//   setting. Expected values authored from the published rules and the note's worked example, not read from the
//   code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSafetyValveCapacity as compute } from "../../calc-steamplant.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("20,700 lb/hr boiler, valves 11,500 @150 and 10,200 @155, MAWP 150", () => {
  const r = compute({ rated_steaming_capacity_lb_hr: 20700, mawp_psig: 150, accumulation_limit_pct: 6, valve1_set_psig: 150, valve1_capacity_lb_hr: 11500, valve2_set_psig: 155, valve2_capacity_lb_hr: 10200, uprated_capacity_lb_hr: 24000 });
  assert.ok(near(r.required_capacity_lb_hr, 20700), "no fuel input, so the plate rating governs");
  assert.ok(near(r.installed_capacity_lb_hr, 11500 + 10200), "21,700 lb/hr installed");
  assert.ok(near(r.margin_lb_hr, 21700 - 20700), "1,000 lb/hr margin");
  assert.ok(near(r.margin_pct, 1000 / 20700 * 100), "4.83% over required");
  assert.equal(r.passes, true, "capacity passes");
  assert.ok(near(r.highest_allowed_psig, 150 * 1.03), "additional-valve ceiling MAWP + 3% = 154.5 psig");
  assert.equal(r.highest_set_compliant, false, "155 psig exceeds 154.5 psig");
  assert.ok(near(r.accumulation_pressure_psig, 150 * 1.06), "6% accumulation = 159 psig");
  assert.ok(near(r.uprated_shortfall_lb_hr, 24000 - 21700), "a 24,000 lb/hr uprate is 2,300 short");
  assert.equal(r.uprate_passes, false);
});

test("fuel input can govern the required capacity over the nameplate", () => {
  const r = compute({ rated_steaming_capacity_lb_hr: 20000, fuel_input_btuh: 30e6, boiler_efficiency: 0.8, steam_enthalpy_rise_btu_lb: 1000, mawp_psig: 150, valve1_set_psig: 150, valve1_capacity_lb_hr: 25000 });
  assert.ok(near(r.capacity_from_fuel_lb_hr, 30e6 * 0.8 / 1000), "fuel makes 24,000 lb/hr");
  assert.ok(near(r.required_capacity_lb_hr, 24000), "the larger figure governs");
  assert.equal(r.fuel_governs, true);
});
