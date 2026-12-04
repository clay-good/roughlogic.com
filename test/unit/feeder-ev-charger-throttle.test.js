// EVEMS equal-share charger throttling: value-pin (calc-feeder.js).
//
// computeEvChargerThrottle: NEC 625.42(A). The EVEMS shares the aggregate limit equally among active
//   chargers, never above a charger's own maximum: throttled = min(charger_max, limit/active);
//   full_rate_count = min(active, floor(limit/charger_max)); all_full = active x charger_max <= limit.
//   Expected values authored from those relations, not read from the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeEvChargerThrottle as compute } from "../../calc-feeder.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("100 A shared among 4 active 40 A chargers -> 25 A each, 2 could run full", () => {
  const r = compute({ aggregate_limit_a: 100, charger_max_a: 40, active_chargers: 4 });
  assert.ok(near(r.share_a, 100 / 4), "25 A equal share");
  assert.ok(near(r.throttled_a, Math.min(40, 100 / 4)), "min(max, share) = 25 A");
  assert.equal(r.full_rate_count, 2, "floor(100/40) = 2 chargers at full rate");
  assert.equal(r.all_full, false, "4 x 40 = 160 A > 100 A limit");
});

test("the throttle never exceeds a charger's own maximum", () => {
  const r = compute({ aggregate_limit_a: 200, charger_max_a: 40, active_chargers: 2 });
  assert.ok(near(r.throttled_a, 40), "share 100 A is capped at the 40 A charger max");
  assert.equal(r.all_full, true, "2 x 40 = 80 A <= 200 A");
});
