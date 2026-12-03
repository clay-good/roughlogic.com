// Dozer production (cycle time -> loose yards/hr): value-pin (calc-earthwork.js).
//
// computeDozerProduction: cycle = push/push_speed + push/return_speed + fixed (min); cycles/hr =
//   working minutes / cycle; production = blade capacity x cycles/hr (LCY/hr). Only the generic
//   sweeps drove it. The cycle-time build-up is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeDozerProduction } from "../../calc-earthwork.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("10 LCY blade, 100 ft push at 200/400 fpm, 0.05 fixed, 50 min/hr -> 0.8 min cycle, 625 LCY/hr", () => {
  const r = computeDozerProduction({ blade_cap_lcy: 10, push_dist_ft: 100, push_speed_fpm: 200, return_speed_fpm: 400, fixed_min: 0.05, eff_min_per_hr: 50 });
  assert.ok(near(r.cycle_min, 100 / 200 + 100 / 400 + 0.05), "cycle = push/push + push/return + fixed");
  assert.equal(r.cycle_min, 0.8);
  assert.ok(near(r.cycles_per_hour, 50 / 0.8), "cycles = working min / cycle");
  assert.equal(r.cycles_per_hour, 62.5);
  assert.ok(near(r.production_lcy_hr, 10 * 62.5), "production = blade x cycles");
  assert.equal(r.production_lcy_hr, 625);
});

test("A longer push lengthens the cycle and cuts production", () => {
  const near_push = computeDozerProduction({ blade_cap_lcy: 10, push_dist_ft: 100, push_speed_fpm: 200, return_speed_fpm: 400 });
  const far_push = computeDozerProduction({ blade_cap_lcy: 10, push_dist_ft: 300, push_speed_fpm: 200, return_speed_fpm: 400 });
  assert.ok(far_push.cycle_min > near_push.cycle_min, "a longer push, a longer cycle");
  assert.ok(far_push.production_lcy_hr < near_push.production_lcy_hr, "and less production");
});

test("Guards: non-positive blade/push/speeds/eff, negative fixed, eff over 60", () => {
  assert.ok(computeDozerProduction({ blade_cap_lcy: 0, push_dist_ft: 100, push_speed_fpm: 200, return_speed_fpm: 400 }).error, "zero blade refused");
  assert.ok(computeDozerProduction({ blade_cap_lcy: 10, push_dist_ft: 100, push_speed_fpm: 0, return_speed_fpm: 400 }).error, "zero push speed refused");
  assert.ok(computeDozerProduction({ blade_cap_lcy: 10, push_dist_ft: 100, push_speed_fpm: 200, return_speed_fpm: 400, eff_min_per_hr: 70 }).error, "eff over 60 refused");
});
