// Dust-control watering (daily water + truck trips): value-pin (calc-earthwork.js).
//
// computeDustControlWater: area SY = length x width / 9; gallons/application = area x rate (gal/sy);
//   trips/application = ceil(gallons / truck capacity); daily = per-application x applications/day.
//   Only the generic sweeps drove it. The area and the per-application build-up are authored here,
//   not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeDustControlWater } from "../../calc-earthwork.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("2000 x 20 ft road, 0.5 gal/sy, 4000 gal truck, 6 apps/day", () => {
  const r = computeDustControlWater({ length_ft: 2000, width_ft: 20, rate_gal_per_sy: 0.5, truck_cap_gal: 4000, applications_per_day: 6 });
  assert.ok(near(r.area_sy, 2000 * 20 / 9), "area SY = L x W / 9");
  assert.ok(near(r.gal_per_app, (2000 * 20 / 9) * 0.5), "gal = area x rate");
  assert.equal(r.trips_per_app, 1, "ceil(2222 / 4000) = 1");
  assert.ok(near(r.daily_gal, r.gal_per_app * 6), "daily gal = per-app x apps");
  assert.equal(r.daily_trips, 6, "trips/app x apps");
});

test("A heavier rate needs more truck trips per application", () => {
  const r = computeDustControlWater({ length_ft: 2000, width_ft: 20, rate_gal_per_sy: 2.0, truck_cap_gal: 4000, applications_per_day: 3 });
  assert.ok(near(r.gal_per_app, (2000 * 20 / 9) * 2.0), "8888 gal/app");
  assert.equal(r.trips_per_app, 3, "ceil(8888 / 4000) = 3");
  assert.equal(r.daily_trips, 9);
});

test("Frequency, not road area, drives the daily budget", () => {
  const few = computeDustControlWater({ length_ft: 2000, width_ft: 20, rate_gal_per_sy: 0.5, applications_per_day: 3 });
  const many = computeDustControlWater({ length_ft: 2000, width_ft: 20, rate_gal_per_sy: 0.5, applications_per_day: 9 });
  assert.ok(near(many.daily_gal, few.daily_gal * 3), "triple the frequency, triple the daily water");
});

test("Guards: non-positive length/width/rate/capacity/applications", () => {
  assert.ok(computeDustControlWater({ length_ft: 0, width_ft: 20 }).error, "zero length refused");
  assert.ok(computeDustControlWater({ length_ft: 2000, width_ft: 20, rate_gal_per_sy: 0 }).error, "zero rate refused");
  assert.ok(computeDustControlWater({ length_ft: 2000, width_ft: 20, truck_cap_gal: 0 }).error, "zero capacity refused");
  assert.ok(computeDustControlWater({ length_ft: 2000, width_ft: 20, applications_per_day: 0 }).error, "zero applications refused");
});
