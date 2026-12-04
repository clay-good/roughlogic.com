// PV performance ratio: value-pin (calc-solar.js).
//
// computePvPerformanceRatio compounds the derate stack multiplicatively: PR = product of (1 - loss_i),
//   total loss = (1 - PR) x 100. Authored from the compounding rule, not the code. Only the generic
//   sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computePvPerformanceRatio as compute } from "../../calc-solar.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Six-factor stack: soiling 2, temp 8, DC wiring 2, inverter 4, mismatch 2, shading 3", () => {
  const r = compute({ soiling: 2, temperature: 8, wiring_dc: 2, inverter: 4, mismatch: 2, shading: 3 });
  const pr = (1 - 0.02) * (1 - 0.08) * (1 - 0.02) * (1 - 0.04) * (1 - 0.02) * (1 - 0.03);
  assert.ok(near(r.pr, pr), "product of (1 - loss) = 0.80632");
  assert.ok(near(r.total_loss_pct, (1 - pr) * 100), "(1 - PR) x 100 = 19.368%");
});

test("Losses compound, they do not add: two 10% losses leave 0.81 not 0.80", () => {
  const r = compute({ soiling: 10, shading: 10 });
  assert.ok(near(r.pr, 0.9 * 0.9), "0.9 x 0.9 = 0.81");
});

test("Guards: no loss entered, a loss at or above 100%", () => {
  assert.ok(compute({}).error, "at least one loss required");
  assert.ok(compute({ soiling: 100 }).error, "each loss under 100%");
});
