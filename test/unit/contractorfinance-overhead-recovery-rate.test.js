// Overhead recovery rate (per-hour and markup bases): value-pin (calc-contractorfinance.js).
//
// computeOverheadRecoveryRate: per-hour basis spreads annual overhead over billable hours ($/hr);
//   markup basis spreads it over annual direct cost as a percent, then applies that percent to a job's
//   direct cost. Authored from the standard recovery method, not the code. Only the generic sweeps
//   drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeOverheadRecoveryRate as compute } from "../../calc-contractorfinance.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("per-hour: $200,000 over 4,000 billable hours is $50/hr", () => {
  const r = compute({ annual_overhead: 200000, basis: "per-hour", billable_hours: 4000 });
  assert.equal(r.basis, "per-hour");
  assert.ok(near(r.rate_hr, 50), "200000 / 4000");
  assert.equal(r.overhead_pct, null);
});

test("markup: $200,000 over $1,000,000 direct is a 20% markup", () => {
  const r = compute({ annual_overhead: 200000, basis: "markup", annual_direct: 1000000, job_direct: 50000 });
  assert.equal(r.basis, "markup");
  assert.ok(near(r.overhead_pct, 20), "200000 / 1000000 * 100");
  assert.ok(near(r.job_overhead, 10000), "50000 * 20%");
  assert.equal(r.rate_hr, null);
});
