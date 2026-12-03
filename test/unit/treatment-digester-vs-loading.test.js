// Digester volatile-solids loading rate: value-pin (calc-treatment.js).
//
// computeDigesterVsLoading: VS fed (lb/day) = feed gpd x 8.34 x TS% x VS%; VSLR = VS fed / volume x
//   1000 (lb VS/day per 1000 ft^3); detention = volume x 7.48 / feed (days). High-rate band 100-400,
//   over-limit above 400. Only the generic sweeps drove it. The 8.34 pounds chain and the per-1000-ft^3
//   loading are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeDigesterVsLoading } from "../../calc-treatment.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("10,000 gpd, 4% TS, 75% VS, 10,000 ft^3 -> 2502 lb VS/day, 250.2 VSLR, 7.48 d detention", () => {
  const r = computeDigesterVsLoading({ feed_flow_gpd: 10000, percent_ts: 4, percent_vs: 75, digester_ft3: 10000 });
  assert.ok(near(r.vs_fed_lb_day, 10000 * 8.34 * 0.04 * 0.75), "VS fed = feed x 8.34 x TS% x VS%");
  assert.equal(r.vs_fed_lb_day, 2502);
  assert.ok(near(r.vslr, 2502 / 10000 * 1000), "VSLR = VS fed / vol x 1000");
  assert.equal(r.vslr, 250.2);
  assert.ok(near(r.dt_days, 10000 * 7.48 / 10000), "detention = vol x 7.48 / feed");
  assert.equal(r.in_band, true, "100-400 high-rate band");
  assert.equal(r.over_limit, false);
});

test("A rich feed at high flow trips the 400 over-limit", () => {
  const r = computeDigesterVsLoading({ feed_flow_gpd: 40000, percent_ts: 5, percent_vs: 80, digester_ft3: 10000 });
  assert.ok(r.vslr > 400, "loading past the limit");
  assert.equal(r.over_limit, true);
});

test("Guards: non-positive feed/volume, TS or VS outside (0,100]", () => {
  assert.ok(computeDigesterVsLoading({ feed_flow_gpd: 0, percent_ts: 4, percent_vs: 75, digester_ft3: 10000 }).error, "zero feed refused");
  assert.ok(computeDigesterVsLoading({ feed_flow_gpd: 10000, percent_ts: 4, percent_vs: 75, digester_ft3: 0 }).error, "zero volume refused");
  assert.ok(computeDigesterVsLoading({ feed_flow_gpd: 10000, percent_ts: 0, percent_vs: 75, digester_ft3: 10000 }).error, "zero TS refused");
  assert.ok(computeDigesterVsLoading({ feed_flow_gpd: 10000, percent_ts: 4, percent_vs: 120, digester_ft3: 10000 }).error, "VS over 100 refused");
});
