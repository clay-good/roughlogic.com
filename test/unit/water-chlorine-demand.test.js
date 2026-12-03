// Chlorine demand: value-pin (calc-water.js).
//
// computeChlorineDemand: chlorine demand = applied dose - measured residual; the dose to hold a target
//   residual = demand + target. A demand over 4 mg/L is flagged (ammonia/organics -> check breakpoint).
//   Only the generic sweeps drove it. The two subtractions and the 4 mg/L flag are authored here from
//   the definition, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeChlorineDemand } from "../../calc-water.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("3.0 applied, 0.8 residual -> 2.2 demand; dose for a 1.0 target -> 3.2", () => {
  const r = computeChlorineDemand({ applied_mg_l: 3.0, measured_residual_mg_l: 0.8, target_residual_mg_l: 1.0 });
  assert.ok(near(r.demand_mg_l, 2.2), "3.0 - 0.8");
  assert.ok(near(r.dose_for_target_mg_l, 3.2), "2.2 + 1.0");
  assert.ok(!r.high_demand, "2.2 is under the 4 mg/L flag");
});

test("A demand over 4 mg/L is flagged", () => {
  const r = computeChlorineDemand({ applied_mg_l: 8, measured_residual_mg_l: 1, target_residual_mg_l: 0.5 });
  assert.ok(near(r.demand_mg_l, 7), "8 - 1");
  assert.ok(r.high_demand, "7 > 4");
});

test("Guards: residual over applied, non-positive applied, negative residual", () => {
  assert.ok(computeChlorineDemand({ applied_mg_l: 2, measured_residual_mg_l: 3 }).error, "residual over applied refused");
  assert.ok(computeChlorineDemand({ applied_mg_l: 0, measured_residual_mg_l: 0 }).error, "zero applied refused");
  assert.ok(computeChlorineDemand({ applied_mg_l: 3, measured_residual_mg_l: -1 }).error, "negative residual refused");
});
