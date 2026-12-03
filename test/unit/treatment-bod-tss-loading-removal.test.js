// BOD/TSS mass loading and percent removal: value-pin (calc-treatment.js).
//
// computeBodTssLoadingRemoval: load (lb/day) = flow (MGD) x concentration (mg/L) x 8.34, applied to
//   influent and effluent; removed = influent - effluent load; removal% = (influent - effluent)/influent
//   x 100. An effluent above the influent is a negative-removal upset. Only the generic sweeps drove it.
//   The 8.34 pounds formula is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeBodTssLoadingRemoval } from "../../calc-treatment.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("2 MGD, 200 -> 20 mg/L -> 3336/333.6 lb/day, 3002.4 removed, 90% removal", () => {
  const r = computeBodTssLoadingRemoval({ flow_mgd: 2, influent_mgl: 200, effluent_mgl: 20 });
  assert.ok(near(r.influent_lb_day, 2 * 200 * 8.34), "load = flow x conc x 8.34");
  assert.equal(r.influent_lb_day, 3336);
  assert.ok(near(r.effluent_lb_day, 2 * 20 * 8.34));
  assert.ok(near(r.removed_lb_day, 3336 - 333.6));
  assert.ok(near(r.removal_pct, (200 - 20) / 200 * 100), "removal% = (inf - eff)/inf x 100");
  assert.equal(r.removal_pct, 90);
  assert.equal(r.upset, false);
});

test("Load scales with flow; removal% does not", () => {
  const small = computeBodTssLoadingRemoval({ flow_mgd: 2, influent_mgl: 200, effluent_mgl: 20 });
  const big = computeBodTssLoadingRemoval({ flow_mgd: 4, influent_mgl: 200, effluent_mgl: 20 });
  assert.ok(near(big.removed_lb_day, small.removed_lb_day * 2), "twice the flow, twice the load");
  assert.equal(big.removal_pct, small.removal_pct, "same concentrations, same efficiency");
});

test("An effluent above the influent is a negative-removal upset (reported, not errored)", () => {
  const r = computeBodTssLoadingRemoval({ flow_mgd: 2, influent_mgl: 100, effluent_mgl: 150 });
  assert.ok(r.removal_pct < 0, "negative removal");
  assert.equal(r.upset, true);
});

test("Guards: non-positive flow/influent, negative effluent", () => {
  assert.ok(computeBodTssLoadingRemoval({ flow_mgd: 0, influent_mgl: 200, effluent_mgl: 20 }).error, "zero flow refused");
  assert.ok(computeBodTssLoadingRemoval({ flow_mgd: 2, influent_mgl: 0, effluent_mgl: 20 }).error, "zero influent refused");
  assert.ok(computeBodTssLoadingRemoval({ flow_mgd: 2, influent_mgl: 200, effluent_mgl: -1 }).error, "negative effluent refused");
});
