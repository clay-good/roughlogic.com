// Transformer diversified loading: value-pin (calc-lineworker.js).
//
// computeTransformerDiversityLoading: diversified demand = customers x individual peak x
//   coincidence factor; continuous loading = diversified / continuous rating; the classic diversity
//   factor is the reciprocal of the coincidence factor; load factor = average / diversified. Only
//   the generic sweeps drove it. Values authored from the demand relations, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeTransformerDiversityLoading as compute } from "../../calc-lineworker.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("8 houses, 9.5 kVA each, 0.62 coincidence, 25 kVA pot, 50 kVA short-time, 18 kVA avg", () => {
  const r = compute({ customers: 8, individual_peak_kva: 9.5, diversity_factor: 0.62, continuous_rating_kva: 25, short_time_rating_kva: 50, average_demand_kva: 18 });
  assert.ok(near(r.connected_kva, 8 * 9.5), "76 kVA connected");
  assert.ok(near(r.diversified_kva, 76 * 0.62), "47.12 kVA diversified");
  assert.ok(near(r.continuous_loading_pct, 47.12 / 25 * 100), "188.5% of continuous");
  assert.ok(near(r.short_time_loading_pct, 47.12 / 50 * 100), "94.2% of short-time");
  assert.equal(r.within_continuous, false);
  assert.equal(r.within_short_time, true);
});

test("Classic diversity factor is the reciprocal; load factor is average over diversified", () => {
  const r = compute({ customers: 8, individual_peak_kva: 9.5, diversity_factor: 0.62, continuous_rating_kva: 25, short_time_rating_kva: 50, average_demand_kva: 18 });
  assert.ok(near(r.classic_diversity_factor, 1 / 0.62), "1.613");
  assert.ok(near(r.load_factor, 18 / 47.12), "0.382");
  assert.ok(near(r.customers_at_continuous, 25 / (9.5 * 0.62)), "4.24 customers to the rating");
});

test("Guards: coincidence factor out of range, average above diversified peak", () => {
  assert.ok(compute({ customers: 8, individual_peak_kva: 9.5, diversity_factor: 1.5, continuous_rating_kva: 25 }).error, "coincidence <= 1");
  assert.ok(compute({ customers: 8, individual_peak_kva: 9.5, diversity_factor: 0.62, continuous_rating_kva: 25, average_demand_kva: 100 }).error, "average cannot exceed diversified");
});
