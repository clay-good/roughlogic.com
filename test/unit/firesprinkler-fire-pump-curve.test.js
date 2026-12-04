// Fire pump curve limits (NFPA 20): value-pin (calc-firesprinkler.js).
//
// computeFirePumpCurve: churn limit = 1.40 x rated psi, overload flow = 1.50 x rated gpm, overload
//   minimum = 0.65 x rated psi; churn/overload OK against those limits. Authored from NFPA 20, not the
//   code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeFirePumpCurve as compute } from "../../calc-firesprinkler.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("750 gpm / 100 psi pump, churn 130, overload 70", () => {
  const r = compute({ rated_gpm: 750, rated_psi: 100, churn_psi: 130, overload_psi: 70 });
  assert.ok(near(r.churn_limit_psi, 140), "1.40 x 100");
  assert.ok(near(r.overload_flow_gpm, 1125), "1.50 x 750");
  assert.ok(near(r.overload_min_psi, 65), "0.65 x 100");
  assert.equal(r.churn_ok, true, "130 <= 140");
  assert.equal(r.overload_ok, true, "70 >= 65");
  assert.ok(near(r.churn_margin_pct, 10), "(140-130)/100");
  assert.ok(near(r.overload_margin_pct, 5), "(70-65)/100");
});

test("Churn above 140% of rated fails the limit", () => {
  const r = compute({ rated_gpm: 750, rated_psi: 100, churn_psi: 145, overload_psi: 70 });
  assert.equal(r.churn_ok, false, "145 > 140");
});

test("Guards: nonpositive rated flow, nonpositive rated pressure", () => {
  assert.ok(compute({ rated_gpm: 0, rated_psi: 100 }).error, "gpm > 0");
  assert.ok(compute({ rated_gpm: 750, rated_psi: 0 }).error, "psi > 0");
});
