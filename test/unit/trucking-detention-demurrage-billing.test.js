// Detention / demurrage billing: value-pin (calc-trucking.js).
//
// computeDetentionDemurrageBilling: chargeable hours = max(0, actual - free); charge = hours x rate;
//   opportunity cost = hours x the truck's on-road revenue/hr; shortfall = opportunity - billable. Only the
//   generic sweeps drove it. The billing arithmetic is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeDetentionDemurrageBilling as compute } from "../../calc-trucking.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("2 free, 5 actual, $50/hr detention, $90/hr on-road -> 3 hr, $150 billed, $270 lost, $120 short", () => {
  const r = compute({ free_hours: 2, actual_hours: 5, rate_usd_hr: 50, truck_rev_usd_hr: 90 });
  assert.ok(near(r.detention_hours, 5 - 2), "hours beyond free time");
  assert.ok(near(r.billable_usd, 3 * 50), "hours x detention rate");
  assert.ok(near(r.opportunity_usd, 3 * 90), "hours x on-road revenue");
  assert.ok(near(r.shortfall_usd, 3 * 90 - 3 * 50), "the gap the detention rate does not cover");
});

test("Inside the free time there is nothing to bill", () => {
  const r = compute({ free_hours: 2, actual_hours: 2, rate_usd_hr: 50, truck_rev_usd_hr: 90 });
  assert.ok(near(r.detention_hours, 0), "max(0, actual-free) floors at zero");
  assert.ok(near(r.billable_usd, 0));
});

test("With no on-road revenue entered the shortfall is not computed", () => {
  const r = compute({ free_hours: 2, actual_hours: 5, rate_usd_hr: 50 });
  assert.equal(r.shortfall_usd, null, "no opportunity figure without a revenue rate");
});

test("Guards: negative hours or rates", () => {
  assert.ok(compute({ free_hours: -1, actual_hours: 5, rate_usd_hr: 50 }).error, "negative free refused");
  assert.ok(compute({ free_hours: 2, actual_hours: 5, rate_usd_hr: -1 }).error, "negative rate refused");
});
