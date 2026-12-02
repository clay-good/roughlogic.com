// ACI 318-19 anchor tension-shear interaction: value-pin (calc-concrete.js).
//
// computeConcreteAnchorInteraction is ACI 318-19 17.8: where Vua/phiVn <= 0.2
// the full tension strength is permitted, where Nua/phiNn <= 0.2 the full shear
// strength is permitted, and otherwise Nua/phiNn + Vua/phiVn <= 1.2 (17.8.3),
// with each demand also required to clear its own capacity. Only the generic
// bounds sweeps drove it; no test pinned the values. These are the ACI 17.8
// provisions, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeConcreteAnchorInteraction } from "../../calc-concrete.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Both demands over 20%: the sum <= 1.2 interaction governs", () => {
  const r = computeConcreteAnchorInteraction({ nua_lb: 6000, vua_lb: 3000, phi_nn_lb: 9831, phi_vn_lb: 5112 });
  assert.ok(near(r.tension_ratio, 6000 / 9831), "tension ratio ~0.610");
  assert.ok(near(r.shear_ratio, 3000 / 5112), "shear ratio ~0.587");
  assert.equal(r.branch, "interaction (both over 20%)", "interaction branch");
  assert.ok(near(r.sum_ratio, 6000 / 9831 + 3000 / 5112), "sum of ratios");
  assert.ok(near(r.limit, 1.2), "limit 1.2");
  assert.ok(Math.abs(r.utilization_pct - 99.76) < 0.1, `~99.76% utilization, got ${r.utilization_pct}`);
  assert.equal(r.pass, true, "sum ~1.197 < 1.2 -> passes");
});

test("Shear under 20% permits the full tension strength", () => {
  const r = computeConcreteAnchorInteraction({ nua_lb: 9000, vua_lb: 500, phi_nn_lb: 9831, phi_vn_lb: 5112 });
  assert.ok(r.shear_ratio <= 0.2, "shear ratio under 20%");
  assert.equal(r.branch, "full tension permitted (shear under 20%)", "full-tension branch");
  assert.ok(near(r.limit, 1.0), "limit 1.0 (own-capacity only)");
  assert.equal(r.pass, true, "tension ratio ~0.915 < 1.0");
});

test("Tension under 20% permits the full shear strength", () => {
  const r = computeConcreteAnchorInteraction({ nua_lb: 1000, vua_lb: 5000, phi_nn_lb: 9831, phi_vn_lb: 5112 });
  assert.ok(r.tension_ratio <= 0.2, "tension ratio under 20%");
  assert.equal(r.branch, "full shear permitted (tension under 20%)", "full-shear branch");
  assert.equal(r.pass, true, "shear ratio ~0.978 < 1.0");
});

test("A combined overload fails even when each demand alone clears its capacity", () => {
  const r = computeConcreteAnchorInteraction({ nua_lb: 9000, vua_lb: 5000, phi_nn_lb: 9831, phi_vn_lb: 5112 });
  assert.ok(r.tension_ratio < 1.0 && r.shear_ratio < 1.0, "each demand under its own capacity");
  assert.ok(r.sum_ratio > 1.2, "but the sum exceeds 1.2");
  assert.equal(r.pass, false, "combined interaction fails");
});

test("An individual tension overload fails outright", () => {
  const r = computeConcreteAnchorInteraction({ nua_lb: 12000, vua_lb: 0, phi_nn_lb: 9831, phi_vn_lb: 5112 });
  assert.ok(r.tension_ratio > 1.0, "tension demand exceeds phiNn");
  assert.equal(r.pass, false, "fails its own capacity");
});

test("Invalid inputs are refused", () => {
  assert.ok(computeConcreteAnchorInteraction({ nua_lb: -1, vua_lb: 0, phi_nn_lb: 9831, phi_vn_lb: 5112 }).error, "Nua < 0");
  assert.ok(computeConcreteAnchorInteraction({ nua_lb: 6000, vua_lb: -1, phi_nn_lb: 9831, phi_vn_lb: 5112 }).error, "Vua < 0");
  assert.ok(computeConcreteAnchorInteraction({ nua_lb: 6000, vua_lb: 3000, phi_nn_lb: 0, phi_vn_lb: 5112 }).error, "phiNn <= 0");
  assert.ok(computeConcreteAnchorInteraction({ nua_lb: 6000, vua_lb: 3000, phi_nn_lb: 9831, phi_vn_lb: 0 }).error, "phiVn <= 0");
});
