// Debt yield (NOI / loan) and max loan: value-pin (calc-realestate.js).
//
// computeDebtYield: yield = NOI/loan x100; max loan = NOI/(target/100). Only the generic sweeps drove it.
//   Values authored from the debt-yield definition, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeDebtYield as compute } from "../../calc-realestate.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("NOI 120k on a 1.5M loan = 8% debt yield", () => {
  const r = compute({ mode: "yield", noi: 120000, loan: 1500000 });
  assert.ok(near(r.debt_yield_pct, 120000 / 1500000 * 100), "8.0%");
  assert.match(r.band, /floor/, "near the 8-10% lender floor");
});

test("Max loan from an 8% target debt yield", () => {
  const r = compute({ mode: "maxloan", noi: 120000, dy_target: 8 });
  assert.ok(near(r.max_loan, 120000 / (8 / 100)), "1.5M max loan");
});

test("Guards: fraction target, non-positive NOI", () => {
  assert.ok(compute({ mode: "maxloan", noi: 120000, dy_target: 0.08 }).error, "percent not fraction");
  assert.ok(compute({ mode: "yield", noi: 0, loan: 1500000 }).error, "NOI positive");
});
