// Grinding-wheel safe RPM from the blotter SFPM rating: value-pin (calc-machining.js).
//
// computeGrindingWheelRpm: surface speed SFPM = pi x D_in x RPM / 12, so the wheel's rated max RPM =
//   rated SFPM x 12 / (pi x D); the grinder is within rating when its RPM <= that max. Only the generic
//   sweeps drove it. The surface-speed identity is authored here (ANSI B7.1), not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeGrindingWheelRpm as compute } from "../../calc-machining.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("7 in wheel rated 6500 SFPM -> max 3547 rpm; a 3450 rpm grinder is within rating", () => {
  const r = compute({ wheel_diameter_in: 7, rated_max_sfpm: 6500, grinder_rpm: 3450 });
  assert.ok(near(r.max_rpm, 6500 * 12 / (Math.PI * 7)), "rated SFPM x 12 / (pi D)");
  assert.ok(near(r.max_rpm, 3546.9, 1e-1), "~3547 rpm");
  assert.ok(near(r.actual_sfpm, Math.PI * 7 * 3450 / 12), "pi D RPM / 12");
  assert.equal(r.within_rating, true);
  assert.equal(r.verdict, "WITHIN RATING");
});

test("A grinder faster than the wheel's max RPM is over rated speed", () => {
  const r = compute({ wheel_diameter_in: 7, rated_max_sfpm: 6500, grinder_rpm: 4000 });
  assert.equal(r.within_rating, false);
  assert.equal(r.verdict, "OVER RATED SPEED");
  assert.ok(r.margin_rpm < 0, "negative margin");
});

test("Guards: non-positive diameter, rating, grinder speed", () => {
  assert.ok(compute({ wheel_diameter_in: 0, rated_max_sfpm: 6500, grinder_rpm: 3450 }).error, "zero diameter refused");
  assert.ok(compute({ wheel_diameter_in: 7, rated_max_sfpm: 0, grinder_rpm: 3450 }).error, "zero rating refused");
  assert.ok(compute({ wheel_diameter_in: 7, rated_max_sfpm: 6500, grinder_rpm: 0 }).error, "zero grinder speed refused");
});
