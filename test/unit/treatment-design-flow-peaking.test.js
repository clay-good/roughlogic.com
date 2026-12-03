// Design flow with Harmon peak / Gifft minimum: value-pin (calc-treatment.js).
//
// computeDesignFlowPeaking: average = population x per-capita (gpcd); Harmon peak factor =
//   1 + 14/(4 + sqrt(P_thousands)); peak = average x PF; Gifft minimum ratio = min(1, 0.2 x
//   P_thousands^(1/6)); minimum = average x that. Only the generic sweeps drove it. The Harmon and
//   Gifft relations are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeDesignFlowPeaking } from "../../calc-treatment.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("50,000 people at 100 gpcd -> 5.0 avg MGD, ~11.3 peak, ~1.9 minimum", () => {
  const r = computeDesignFlowPeaking({ population: 50000, per_capita_gpcd: 100 });
  assert.ok(near(r.avg_flow_mgd, 50000 * 100 / 1e6), "avg = population x gpcd");
  assert.equal(r.avg_flow_mgd, 5);
  assert.ok(near(r.avg_flow_gpm, 50000 * 100 / 1440), "gpm = gpd / 1440");
  const pf = 1 + 14 / (4 + Math.sqrt(50));
  assert.ok(near(r.harmon_pf, pf), "PF = 1 + 14/(4 + sqrt(P thousands))");
  assert.ok(near(r.peak_flow_mgd, 5 * pf), "peak = avg x PF");
  assert.ok(r.peak_flow_mgd > 11.2 && r.peak_flow_mgd < 11.4, "~11.3 MGD");
  const gifft = Math.min(1, 0.2 * Math.pow(50, 1 / 6));
  assert.ok(near(r.gifft_min_ratio, gifft), "Gifft = min(1, 0.2 P^(1/6))");
  assert.ok(near(r.min_flow_mgd, 5 * gifft), "minimum = avg x Gifft");
});

test("The Harmon peak factor falls as the system grows", () => {
  const small = computeDesignFlowPeaking({ population: 5000, per_capita_gpcd: 100 });
  const big = computeDesignFlowPeaking({ population: 1000000, per_capita_gpcd: 100 });
  assert.ok(big.harmon_pf < small.harmon_pf, "diversity smooths demand at scale");
  assert.ok(big.harmon_pf > 1.38 && big.harmon_pf < 1.40, "~1.39 at 1,000,000");
});

test("Average flow is linear in population and per-capita", () => {
  const base = computeDesignFlowPeaking({ population: 50000, per_capita_gpcd: 100 });
  const dblPop = computeDesignFlowPeaking({ population: 100000, per_capita_gpcd: 100 });
  assert.ok(near(dblPop.avg_flow_mgd, base.avg_flow_mgd * 2), "twice the people, twice the flow");
});

test("Guards: non-positive population or per-capita", () => {
  assert.ok(computeDesignFlowPeaking({ population: 0, per_capita_gpcd: 100 }).error, "zero population refused");
  assert.ok(computeDesignFlowPeaking({ population: 50000, per_capita_gpcd: 0 }).error, "zero per-capita refused");
});
