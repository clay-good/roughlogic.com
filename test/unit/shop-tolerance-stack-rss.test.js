// Tolerance stack-up (worst-case vs RSS): value-pin (calc-shop.js).
//
// computeToleranceStackRss is standard GD&T stack math:
//   worst-case tolerance = sum of the half-widths (every part at its extreme)
//   RSS (statistical) tolerance = sqrt(sum of squares)
// RSS is never looser than worst-case (equal for a single dimension). Only the generic
// sweeps drove it. The two formulas and the three-dim anchor are authored here, not read
// from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeToleranceStackRss } from "../../calc-shop.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Gap 0.020, three +/-0.005 dims -> WC 0.015, RSS sqrt(3) x 0.005", () => {
  const r = computeToleranceStackRss({ nominal_gap_in: 0.020, tolerances: "0.005, 0.005, 0.005" });
  assert.equal(r.n, 3);
  assert.ok(near(r.tol_wc, 0.005 + 0.005 + 0.005), "worst-case = sum of half-widths");
  assert.ok(near(r.tol_wc, 0.015));
  assert.ok(near(r.tol_rss, Math.sqrt(3 * 0.005 ** 2)), "RSS = sqrt(sum of squares)");
  assert.ok(near(r.tol_rss, 0.008660254037844387));
  // The reported fit limits are gap +/- each tolerance.
  assert.ok(near(r.gap_wc_hi, 0.020 + 0.015) && near(r.gap_wc_lo, 0.020 - 0.015), "WC fit = gap +/- WC");
  assert.ok(near(r.gap_rss_hi, 0.020 + r.tol_rss) && near(r.gap_rss_lo, 0.020 - r.tol_rss), "RSS fit = gap +/- RSS");
});

test("RSS is tighter than worst-case for a chain, and equal for one dimension", () => {
  const chain = computeToleranceStackRss({ nominal_gap_in: 0.020, tolerances: "0.005, 0.005, 0.005" });
  assert.ok(chain.tol_rss < chain.tol_wc, "RSS (0.00866) < worst-case (0.015)");
  const single = computeToleranceStackRss({ nominal_gap_in: 0.020, tolerances: "0.005" });
  assert.ok(near(single.tol_rss, single.tol_wc), "one dimension: RSS = worst-case");
  assert.ok(near(single.tol_rss, 0.005));
});

test("A negative nominal gap is allowed (an interference); tolerances accept spaces or commas", () => {
  const r = computeToleranceStackRss({ nominal_gap_in: -0.010, tolerances: "0.004 0.003" });
  assert.equal(r.n, 2, "space-separated parsed as two dims");
  assert.ok(near(r.tol_wc, 0.007), "0.004 + 0.003");
  assert.ok(near(r.gap_wc_hi, -0.010 + 0.007), "fit hi = gap + WC");
});

test("Guards: no tolerances, a non-finite gap, and a negative half-width are refused", () => {
  assert.ok(computeToleranceStackRss({ nominal_gap_in: 0.02, tolerances: "" }).error, "no tolerances refused");
  assert.ok(computeToleranceStackRss({ nominal_gap_in: NaN, tolerances: "0.005" }).error, "non-finite gap refused");
  assert.ok(computeToleranceStackRss({ nominal_gap_in: 0.02, tolerances: "0.005, -0.001" }).error, "negative half-width refused");
});
