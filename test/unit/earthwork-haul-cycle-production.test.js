// Haul-truck cycle production and loader-matched fleet: value-pin (calc-earthwork.js).
//
// computeHaulCycleProduction: cycle = load + haul + dump + return + spot (min); loads/hr = working
//   minutes / cycle; one-truck production = capacity x loads/hr. Matched trucks = ceil(cycle/load);
//   the loader caps the fleet at capacity x working-minutes / load, so fleet = min(trucks x truck
//   production, loader capacity). Only the generic sweeps drove it. The cycle build-up and the
//   loader-match are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeHaulCycleProduction } from "../../calc-earthwork.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("20 LCY, 5 load / 10 haul / 1.5 dump / 8 return / 0.5 spot, 50 min/hr -> 25 min cycle, 2 loads/hr, 40 LCY/hr, 5 trucks", () => {
  const r = computeHaulCycleProduction({ truck_cap_lcy: 20, load_min: 5, haul_min: 10, dump_min: 1.5, return_min: 8, spot_min: 0.5, eff_min_per_hr: 50 });
  assert.equal(r.cycle_min, 25, "sum of the five legs");
  assert.ok(near(r.loads_per_hour, 50 / 25), "loads = working min / cycle");
  assert.equal(r.production_lcy_hr, 40, "one truck = cap x loads/hr");
  assert.equal(r.trucks_to_match, 5, "ceil(cycle / load)");
  assert.ok(near(r.loader_capacity_lcy_hr, 20 * 50 / 5), "loader = cap x working min / load");
  assert.equal(r.loader_capacity_lcy_hr, 200);
  assert.equal(r.fleet_production_lcy_hr, 200, "5 trucks x 40 = loader cap, balanced");
});

test("When the matched truck count rounds up, the loader governs the fleet output", () => {
  const r = computeHaulCycleProduction({ truck_cap_lcy: 20, load_min: 4, haul_min: 6, dump_min: 1, return_min: 6, spot_min: 1, eff_min_per_hr: 50 });
  assert.equal(r.cycle_min, 18);
  assert.equal(r.trucks_to_match, 5, "ceil(18 / 4) = 5");
  assert.equal(r.loader_governs, true, "5 trucks overrun the loader");
  assert.ok(near(r.fleet_production_lcy_hr, r.loader_capacity_lcy_hr), "fleet capped at loader capacity");
});

test("A longer haul lengthens the cycle and needs more trucks", () => {
  const near_h = computeHaulCycleProduction({ truck_cap_lcy: 20, load_min: 5, haul_min: 5, return_min: 4 });
  const far_h = computeHaulCycleProduction({ truck_cap_lcy: 20, load_min: 5, haul_min: 20, return_min: 16 });
  assert.ok(far_h.cycle_min > near_h.cycle_min, "longer haul, longer cycle");
  assert.ok(far_h.trucks_to_match > near_h.trucks_to_match, "and more trucks to keep the loader busy");
});

test("Guards: non-positive capacity/load/eff, negative legs, eff over 60", () => {
  assert.ok(computeHaulCycleProduction({ truck_cap_lcy: 0, load_min: 5 }).error, "zero capacity refused");
  assert.ok(computeHaulCycleProduction({ truck_cap_lcy: 20, load_min: 0 }).error, "zero load refused");
  assert.ok(computeHaulCycleProduction({ truck_cap_lcy: 20, load_min: 5, haul_min: -1 }).error, "negative haul refused");
  assert.ok(computeHaulCycleProduction({ truck_cap_lcy: 20, load_min: 5, eff_min_per_hr: 70 }).error, "eff over 60 refused");
});
