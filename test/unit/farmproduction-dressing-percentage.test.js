// Carcass dressing percentage and freezer yield: value-pin (calc-farmproduction.js).
//
// computeDressingPercentage: dressing % = hot carcass / live weight x 100; chilled carcass = hot x
//   (1 - chill shrink/100); freezer yield = chilled x cutting yield/100 (UW-Madison Extension). The
//   cutting yield applies to the CHILLED carcass, not the hot one. Only the generic sweeps drove it.
//   The balance is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeDressingPercentage as compute } from "../../calc-farmproduction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("1200 lb steer, 744 lb carcass, 67% cutting, 3.5% shrink -> 62.0% dressing, 718 chilled, 481 freezer", () => {
  const r = compute({ live_weight_lb: 1200, hot_carcass_weight_lb: 744, cutting_yield_pct: 67, chill_shrink_pct: 3.5 });
  assert.ok(near(r.dressing_pct, 744 / 1200 * 100), "hot / live = 62.0%");
  assert.ok(near(r.chilled_carcass_lb, 744 * (1 - 3.5 / 100)), "hot x (1 - shrink) = 717.96 lb");
  assert.ok(near(r.boneless_yield_lb, r.chilled_carcass_lb * 67 / 100), "chilled x cutting yield = 481 lb");
});

test("Cutting yield is taken off the chilled carcass, not the hot weight", () => {
  const r = compute({ live_weight_lb: 1200, hot_carcass_weight_lb: 744, cutting_yield_pct: 67, chill_shrink_pct: 3.5 });
  assert.ok(!near(r.boneless_yield_lb, 744 * 0.67), "not the hot-weight basis (would be 498 lb)");
});

test("Guards: carcass above live weight, cutting yield out of (0,100], chill shrink out of [0,100)", () => {
  assert.ok(compute({ live_weight_lb: 1200, hot_carcass_weight_lb: 1300, cutting_yield_pct: 67, chill_shrink_pct: 3.5 }).error, "carcass > live refused");
  assert.ok(compute({ live_weight_lb: 1200, hot_carcass_weight_lb: 744, cutting_yield_pct: 0, chill_shrink_pct: 3.5 }).error, "zero cutting yield refused");
  assert.ok(compute({ live_weight_lb: 1200, hot_carcass_weight_lb: 744, cutting_yield_pct: 67, chill_shrink_pct: 100 }).error, "100% shrink refused");
  assert.ok(compute({ live_weight_lb: 0, hot_carcass_weight_lb: 744, cutting_yield_pct: 67 }).error, "zero live weight refused");
});
