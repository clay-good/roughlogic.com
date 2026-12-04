// Idle fuel cost: value-pin (calc-truckingfield.js).
//
// computeIdleFuelCost: annual idle hours = hrs/day x days; gallons = hours x gph; cost = gallons
//   x price; fleet = cost x trucks; wear-equivalent miles = hours x mi/engine-hour; idle cost
//   per fleet mile = fleet cost / fleet miles x 100 cents. Authored from the idle arithmetic,
//   not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeIdleFuelCost as compute } from "../../calc-truckingfield.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("6 hr/day, 250 days, 0.8 gph, $4.10, 20 trucks, 7 mi/hr, 2.2M fleet miles", () => {
  const r = compute({ idle_hours_per_day: 6, operating_days: 250, idle_gph: 0.8, fuel_price: 4.10, trucks: 20, miles_per_engine_hour: 7, fleet_annual_miles: 2200000 });
  assert.ok(near(r.annual_idle_hours, 6 * 250), "1,500 hr/yr");
  assert.ok(near(r.annual_gallons, 1500 * 0.8), "1,200 gal");
  assert.ok(near(r.annual_cost, 1200 * 4.10), "$4,920 per truck");
  assert.ok(near(r.fleet_cost, 4920 * 20), "$98,400 fleet");
  assert.ok(near(r.equivalent_miles, 1500 * 7), "10,500 wear-equivalent miles");
  assert.ok(near(r.cost_per_mile_cents, 98400 / 2200000 * 100), "~4.47 cents/mile");
});

test("with no fleet-mile figure the per-mile cost is null", () => {
  const r = compute({ idle_hours_per_day: 6, operating_days: 250, idle_gph: 0.8, fuel_price: 4.10, trucks: 20, miles_per_engine_hour: 7, fleet_annual_miles: 0 });
  assert.equal(r.cost_per_mile_cents, null);
});
