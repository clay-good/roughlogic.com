// Beverage CO2 cylinder duration: value-pin (calc-kitchen.js).
//
// computeBeverageCo2Duration: kegs per cylinder = cylinder lb / lb CO2 per keg; days = kegs / kegs per
//   day; the change-out point keeps a reserve: change-out kegs = kegs x (1 - reserve), change-out days
//   = that / kegs per day. Only the generic sweeps drove it. The per-keg division and the reserve
//   hold-back are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeBeverageCo2Duration } from "../../calc-kitchen.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("20 lb cylinder, 1.2 lb/keg, 2 kegs/day, 20% reserve", () => {
  const r = computeBeverageCo2Duration({ cylinder_lb: 20, lb_co2_per_keg: 1.2, kegs_per_day: 2, reserve_fraction: 0.2 });
  assert.ok(near(r.kegs_per_cylinder, 20 / 1.2), "kegs = cylinder / lb per keg");
  assert.ok(near(r.days_of_supply, (20 / 1.2) / 2), "days = kegs / kegs per day");
  assert.ok(near(r.changeout_kegs, (20 / 1.2) * 0.8), "change-out holds the reserve");
  assert.ok(near(r.changeout_days, (20 / 1.2) * 0.8 / 2));
  assert.ok(r.kegs_per_cylinder > 16.6 && r.kegs_per_cylinder < 16.7, "~16.7 kegs");
});

test("A higher-pressure system (more lb/keg) empties the cylinder sooner", () => {
  const direct = computeBeverageCo2Duration({ cylinder_lb: 20, lb_co2_per_keg: 1.2, kegs_per_day: 2 });
  const long = computeBeverageCo2Duration({ cylinder_lb: 20, lb_co2_per_keg: 1.5, kegs_per_day: 2 });
  assert.ok(long.kegs_per_cylinder < direct.kegs_per_cylinder, "more gas per keg, fewer kegs");
});

test("Guards: non-positive inputs and reserve outside [0,1)", () => {
  assert.ok(computeBeverageCo2Duration({ cylinder_lb: 0, lb_co2_per_keg: 1.2, kegs_per_day: 2 }).error, "zero cylinder refused");
  assert.ok(computeBeverageCo2Duration({ cylinder_lb: 20, lb_co2_per_keg: 1.2, kegs_per_day: 0 }).error, "zero kegs/day refused");
  assert.ok(computeBeverageCo2Duration({ cylinder_lb: 20, lb_co2_per_keg: 1.2, kegs_per_day: 2, reserve_fraction: 1 }).error, "reserve 1 refused");
});
