// Concrete pour rate-of-rise identity: value-pin (calc-construction.js).
//
// computeConcretePourRate is the rate-of-rise identity that feeds formwork-pressure:
// rate of rise (ft/hr) = placement rate (cy/hr) * 27 / form plan footprint (ft^2),
// pour duration = total volume / placement rate, and delivery cadence = placement
// rate / truck load. Only the generic bounds sweeps drove it; no test pinned the
// values. These are the volumetric relations (27 ft^3 per cy), not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeConcretePourRate } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

const EX = { placement_rate_cyhr: 20, form_plan_area_ft2: 100, total_volume_cy: 44.44, truck_load_cy: 10 };

test("Example wall pour: 5.4 ft/hr rise, 2.22 hr, 2 trucks/hr", () => {
  const r = computeConcretePourRate(EX);
  assert.ok(near(r.rate_of_rise_ft_hr, 20 * 27 / 100), "rate of rise = placement * 27 / area = 5.4 ft/hr");
  assert.ok(near(r.rate_of_rise_ft_hr, 5.4), "5.4 ft/hr");
  assert.ok(near(r.pour_hours, 44.44 / 20), "pour hours = volume / placement rate");
  assert.ok(Math.abs(r.pour_hours - 2.222) < 0.001, `~2.22 hr, got ${r.pour_hours}`);
  assert.ok(near(r.trucks_per_hour, 20 / 10), "trucks/hr = placement / truck load = 2.0");
});

test("Volume balance: rate of rise * footprint = placement * 27 ft^3/hr", () => {
  // the rise rate times the plan area is the volumetric placement rate in ft^3/hr
  const r = computeConcretePourRate(EX);
  assert.ok(near(r.rate_of_rise_ft_hr * 100, 20 * 27), "ror * area = placement * 27");
});

test("Pour duration consumes exactly the total volume at the placement rate", () => {
  const r = computeConcretePourRate(EX);
  assert.ok(near(r.pour_hours * 20, 44.44), "pour_hours * placement rate = total volume");
});

test("Rate of rise scales with placement rate and inversely with footprint", () => {
  const base = computeConcretePourRate(EX).rate_of_rise_ft_hr;
  assert.ok(near(computeConcretePourRate({ ...EX, placement_rate_cyhr: 40 }).rate_of_rise_ft_hr, 2 * base), "double placement -> double rise");
  assert.ok(near(computeConcretePourRate({ ...EX, form_plan_area_ft2: 200 }).rate_of_rise_ft_hr, base / 2), "double footprint -> half rise");
  // a thin wall (small footprint) rises dangerously fast for the same placement rate
  assert.ok(computeConcretePourRate({ ...EX, form_plan_area_ft2: 20 }).rate_of_rise_ft_hr > base, "a narrow form rises faster");
});

test("Delivery cadence scales with placement rate and inversely with truck size", () => {
  assert.ok(near(computeConcretePourRate({ ...EX, truck_load_cy: 8 }).trucks_per_hour, 20 / 8), "smaller trucks -> more per hour");
});

test("Non-positive inputs are refused", () => {
  assert.ok(computeConcretePourRate({ ...EX, placement_rate_cyhr: 0 }).error, "zero placement rate refused");
  assert.ok(computeConcretePourRate({ ...EX, form_plan_area_ft2: 0 }).error, "zero footprint refused");
  assert.ok(computeConcretePourRate({ ...EX, total_volume_cy: 0 }).error, "zero volume refused");
  assert.ok(computeConcretePourRate({ ...EX, truck_load_cy: 0 }).error, "zero truck load refused");
});
