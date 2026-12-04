// Naismith hiking time: value-pin (calc-field.js).
//
// computeHikingTime: Naismith's rule -- time = horizontal distance / pace + 1 hour per 600 m (about 2,000 ft) of
//   ascent. Default flat-ground pace is 5 km/h (3 mph); a terrain/fatigue factor scales the whole estimate.
//   Units: 1 mi = 1.609344 km, 1 ft = 0.3048 m. Expected values authored from the published rule, not read from
//   the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeHikingTime as compute } from "../../calc-field.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("10 km with 600 m of ascent at the default 5 km/h pace", () => {
  const r = compute({ distance: 10, distance_unit: "km", ascent: 600, ascent_unit: "m" });
  assert.equal(r.defaulted_speed, true, "pace defaults to 5 km/h");
  assert.ok(near(r.base_hours, 10 / 5), "flat time = 2 h");
  assert.ok(near(r.ascent_hours, 600 / 600), "Naismith +1 h per 600 m = 1 h");
  assert.ok(near(r.subtotal_hours, 3), "3 h total");
  assert.equal(r.total_h, 3);
  assert.equal(r.total_min, 0);
});

test("imperial inputs convert: 6 mi, 2,000 ft ascent, default 3 mph", () => {
  const r = compute({ distance: 6, distance_unit: "mi", ascent: 2000, ascent_unit: "ft" });
  assert.ok(near(r.distance_km, 6 * 1.609344), "9.656 km");
  assert.ok(near(r.ascent_m, 2000 * 0.3048), "609.6 m");
  assert.ok(near(r.base_hours, (6 * 1.609344) / (3 * 1.609344)), "2 h flat");
  assert.ok(near(r.ascent_hours, 2000 * 0.3048 / 600), "1.016 h of ascent");
});

test("the terrain factor scales the whole estimate", () => {
  const r = compute({ distance: 10, distance_unit: "km", ascent: 600, ascent_unit: "m", factor: 1.5 });
  assert.ok(near(r.total_hours, 3 * 1.5), "1.5x heavy-pack / rough-ground factor = 4.5 h");
});
