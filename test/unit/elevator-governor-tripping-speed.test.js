// Governor tripping speed: value-pin (calc-elevator.js).
//
// computeGovernorTrippingSpeed: minimum trip = rated x code-minimum% (commonly 115%); the
//   overspeed switch (A17.1 2.18.4.1.2) opens at <= 90% of the trip speed from 150 to 500 fpm,
//   95% above 500 fpm, 100% only with a speed-reducing switch. Authored from A17.1, not the
//   code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeGovernorTrippingSpeed as compute } from "../../calc-elevator.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("500 fpm rated, 625 fpm mechanical trip, 560 fpm electrical, 90% switch band", () => {
  const r = compute({ rated_speed_fpm: 500, electrical_trip_fpm: 560, mechanical_trip_fpm: 625, code_minimum_pct: 115, code_maximum_fpm: 700 });
  assert.ok(near(r.minimum_trip_fpm, 500 * 115 / 100), "115% of rated = 575 fpm");
  assert.equal(r.switch_limit_used_pct, 90, "150-500 fpm -> 90% rule");
  assert.ok(near(r.switch_max_fpm, 625 * 0.90), "90% of 625 = 562.5 fpm");
  assert.equal(r.in_band, true, "625 is between 575 and 700");
  assert.equal(r.switch_ok, true, "560 <= 562.5 + 0.5");
  assert.equal(r.ordering_ok, true, "electrical trips before mechanical");
});

test("above 500 fpm the switch band is 95%", () => {
  const r = compute({ rated_speed_fpm: 700, electrical_trip_fpm: 820, mechanical_trip_fpm: 875, code_minimum_pct: 115, code_maximum_fpm: 1000 });
  assert.equal(r.switch_limit_used_pct, 95, "over 500 fpm -> 95% rule");
  assert.ok(near(r.switch_max_fpm, 875 * 0.95), "95% of 875 = 831.25 fpm");
});
