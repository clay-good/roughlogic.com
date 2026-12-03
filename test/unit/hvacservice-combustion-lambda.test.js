// Combustion lambda / excess air from flue O2: value-pin (calc-hvacservice.js).
//
// computeCombustionLambda: assuming complete combustion, lambda = 20.9 / (20.9 - O2) (same physics as
//   excess air, lambda = 1 + excess/100). The actual air-fuel ratio by mass = lambda x the
//   stoichiometric AFR, a fuel property (17.2 natural gas, 15.5 propane, 14.5 #2 oil). Only the
//   generic sweeps drove it. The oxygen form and the AFR multiply are authored here, not read from
//   the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCombustionLambda } from "../../calc-hvacservice.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Natural gas at 3% flue O2 -> lambda 1.168, 16.8% excess air, AFR ~20.1", () => {
  const r = computeCombustionLambda({ fuel: "natural_gas", flue_o2_pct: 3 });
  assert.ok(near(r.lambda, 20.9 / (20.9 - 3)), "lambda = 20.9 / (20.9 - O2)");
  assert.ok(near(r.excess_air_pct, (20.9 / 17.9 - 1) * 100), "excess = (lambda - 1) x 100");
  assert.equal(r.afr_stoich, 17.2, "natural gas stoichiometric AFR");
  assert.ok(near(r.afr_actual, (20.9 / 17.9) * 17.2), "actual AFR = lambda x stoichiometric");
});

test("lambda = 1 + excess/100, and at 0% O2 there is no excess air", () => {
  const r0 = computeCombustionLambda({ fuel: "natural_gas", flue_o2_pct: 0 });
  assert.ok(near(r0.lambda, 1), "no residual O2 -> stoichiometric");
  assert.ok(near(r0.excess_air_pct, 0));
  const r = computeCombustionLambda({ fuel: "propane", flue_o2_pct: 5 });
  assert.ok(near(r.lambda, 1 + r.excess_air_pct / 100), "lambda and excess air are the same physics");
  assert.equal(r.afr_stoich, 15.5, "propane stoichiometric AFR");
});

test("#2 oil carries its own stoichiometric AFR", () => {
  const r = computeCombustionLambda({ fuel: "oil2", flue_o2_pct: 4 });
  assert.equal(r.afr_stoich, 14.5);
  assert.ok(near(r.afr_actual, r.lambda * 14.5));
});

test("Guards: unknown fuel, negative O2, O2 at or above 20.9%", () => {
  assert.ok(computeCombustionLambda({ fuel: "coal", flue_o2_pct: 3 }).error, "unknown fuel refused");
  assert.ok(computeCombustionLambda({ fuel: "natural_gas", flue_o2_pct: -1 }).error, "negative O2 refused");
  assert.ok(computeCombustionLambda({ fuel: "natural_gas", flue_o2_pct: 20.9 }).error, "O2 at 20.9% refused");
});
