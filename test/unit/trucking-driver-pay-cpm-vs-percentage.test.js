// Driver pay, cents-per-mile vs percentage-of-linehaul: value-pin (calc-trucking.js).
//
// computeDriverPayCpmVsPercentage: CPM pay = rate x miles; percentage pay = (pct/100) x linehaul; the two are
//   equal at a break-even load rate = CPM / (pct as decimal) $/mi. Above it the percentage wins; below it CPM
//   wins. Only the generic sweeps drove it. The comparison is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeDriverPayCpmVsPercentage as compute } from "../../calc-trucking.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("$0.60/mi, 2000 mi vs 28% of $4000 -> $1200 CPM, $1120 pct, CPM wins; break-even $2.14/mi", () => {
  const r = compute({ cpm_usd: 0.60, pct: 28, miles: 2000, linehaul_usd: 4000 });
  assert.ok(near(r.cpm_pay_usd, 0.60 * 2000), "rate x miles");
  assert.ok(near(r.pct_pay_usd, 0.28 * 4000), "(pct/100) x linehaul");
  assert.ok(near(r.breakeven_rate_usd_mi, 0.60 / 0.28), "CPM / decimal pct = $2.143/mi");
  assert.ok(near(r.load_rate_usd_mi, 4000 / 2000), "$2.00/mi load");
  assert.equal(r.winner, "cents-per-mile", "the $2.00 load is below the $2.14 break-even");
});

test("A high-paying load (above break-even) flips the winner to percentage", () => {
  const r = compute({ cpm_usd: 0.60, pct: 28, miles: 2000, linehaul_usd: 5000 });
  assert.ok(near(r.load_rate_usd_mi, 2.5), "$2.50/mi is above the $2.14 break-even");
  assert.equal(r.winner, "percentage");
});

test("Guards: CPM entered as cents, pct out of range, non-positive miles/linehaul", () => {
  assert.ok(compute({ cpm_usd: 60, pct: 28, miles: 2000, linehaul_usd: 4000 }).error, "60 $/mi (cents typo) refused");
  assert.ok(compute({ cpm_usd: 0.60, pct: 250, miles: 2000, linehaul_usd: 4000 }).error, "250% refused");
  assert.ok(compute({ cpm_usd: 0.60, pct: 28, miles: 0, linehaul_usd: 4000 }).error, "zero miles refused");
});
