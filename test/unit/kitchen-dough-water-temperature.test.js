// Dough water temperature (desired dough temperature): value-pin (calc-kitchen.js).
//
// computeDoughWaterTemperature: straight dough has three factors, so water = DDT x 3 - (flour + room +
//   friction); with a preferment there are four, so water = DDT x 4 - (flour + room + preferment +
//   friction). Only the generic sweeps drove it. The factor count and the water = DDT x N - knowns
//   relation are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeDoughWaterTemperature } from "../../calc-kitchen.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Straight dough: 75 DDT, 68 flour, 72 room, 24 friction -> 61 F water", () => {
  const r = computeDoughWaterTemperature({ desired_dough_temp_f: 75, flour_temp_f: 68, room_temp_f: 72, friction_factor_f: 24, preferment_temp_f: 0 });
  assert.equal(r.factor_count, 3);
  assert.ok(near(r.water_temp_f, 75 * 3 - (68 + 72 + 24)), "water = DDT x 3 - knowns");
  assert.equal(r.water_temp_f, 61);
});

test("With a preferment there are four factors: 78 DDT -> 77 F water", () => {
  const r = computeDoughWaterTemperature({ desired_dough_temp_f: 78, flour_temp_f: 65, room_temp_f: 70, friction_factor_f: 26, preferment_temp_f: 74 });
  assert.equal(r.factor_count, 4);
  assert.ok(near(r.water_temp_f, 78 * 4 - (65 + 70 + 26 + 74)), "water = DDT x 4 - knowns");
  assert.equal(r.water_temp_f, 77);
});

test("A below-freezing result flags ice water; guards reject bad inputs", () => {
  const cold = computeDoughWaterTemperature({ desired_dough_temp_f: 60, flour_temp_f: 80, room_temp_f: 85, friction_factor_f: 30, preferment_temp_f: 0 });
  assert.ok(cold.water_temp_f < 33 && /ice/i.test(cold.practicality), "flags ice water");
  assert.ok(computeDoughWaterTemperature({ desired_dough_temp_f: 0, flour_temp_f: 68, room_temp_f: 72 }).error, "zero DDT refused");
  assert.ok(computeDoughWaterTemperature({ desired_dough_temp_f: 75, flour_temp_f: 68, room_temp_f: 72, friction_factor_f: -5 }).error, "negative friction refused");
});
