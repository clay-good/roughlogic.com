// ESAL traffic loading (AASHTO fourth-power): value-pin (calc-civil.js).
//
// computeEsalTrafficLoading: trucks/day in design lane = AADT (truck%/100) DF LF; first-year ESALs = that x
//   ESALs/truck x 365; growth factor = ((1+g)^n - 1)/g; LEF = (axle/18000)^4. Only the generic sweeps drove
//   it. The relations are authored here from AASHTO, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeEsalTrafficLoading as compute } from "../../calc-civil.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("20,000 AADT, 1% trucks, DF 0.5, 1 ESAL/truck, 2% growth, 20 yr -> 100 trucks/day, GF 24.30, ~886,854 ESALs", () => {
  const r = compute({ aadt: 20000, truck_percent: 1, directional_factor: 0.5, lane_factor: 1.0, esals_per_truck: 1.0, growth_percent: 2, design_life_years: 20 });
  assert.ok(near(r.trucks_per_day_design_lane, 20000 * 0.01 * 0.5 * 1.0), "100 trucks/day in the design lane");
  assert.ok(near(r.first_year_esals, 100 * 1.0 * 365), "36,500 first-year ESALs");
  assert.ok(near(r.growth_factor, (Math.pow(1.02, 20) - 1) / 0.02), "compounded growth factor 24.30");
  assert.ok(near(r.design_esals, 36500 * ((Math.pow(1.02, 20) - 1) / 0.02)), "~886,854 ESALs");
  assert.ok(near(r.car_lef, Math.pow(2000 / 18000, 4)), "car LEF = (2000/18000)^4 = 0.000152");
  assert.ok(near(r.car_axles_per_standard_axle, 1 / Math.pow(2000 / 18000, 4), 1e-6), "~6561 car axles per standard axle");
});

test("Zero growth makes the growth factor exactly the design life (series limit)", () => {
  const r = compute({ aadt: 20000, truck_percent: 1, esals_per_truck: 1.0, growth_percent: 0, design_life_years: 20 });
  assert.ok(near(r.growth_factor, 20), "sum of a flat series = n years");
});

test("A 22,000 lb overload axle does ~2.23x the damage of the standard 18,000 lb axle (fourth power)", () => {
  const r = compute({ aadt: 20000, truck_percent: 1, esals_per_truck: 1.0, growth_percent: 2, design_life_years: 20, overload_axle_lb: 22000 });
  assert.ok(near(r.overload_lef, Math.pow(22000 / 18000, 4)), "LEF 2.23");
  assert.ok(near(r.overload_excess_pct, (Math.pow(22000 / 18000, 4) - 1) * 100), "123% more damage");
});

test("Guards: AADT/truck% out of range, non-positive ESALs/truck or life", () => {
  assert.ok(compute({ aadt: 0, truck_percent: 1, esals_per_truck: 1, design_life_years: 20 }).error, "zero AADT refused");
  assert.ok(compute({ aadt: 20000, truck_percent: 150, esals_per_truck: 1, design_life_years: 20 }).error, "truck%>100 refused");
  assert.ok(compute({ aadt: 20000, truck_percent: 1, esals_per_truck: 0, design_life_years: 20 }).error, "zero ESALs/truck refused");
});
