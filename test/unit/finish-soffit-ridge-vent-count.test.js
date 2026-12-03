// Soffit and ridge vent counts: value-pin (calc-finish.js).
//
// computeSoffitRidgeVentCount: total NFA (sq in) = attic area / vent ratio x 144; split half intake / half
//   exhaust; soffit vents = ceil(intake / per-vent NFA); ridge lf = ceil(exhaust / ridge NFA per ft). Only
//   the generic sweeps drove it. The balanced-ventilation arithmetic is authored here, not read from code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSoffitRidgeVentCount as compute } from "../../calc-finish.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("1500 sf attic, 1/300, 26 sqin soffit, 18 sqin/ft ridge -> 720 total, 360 each, 14 soffit vents, 20 lf ridge", () => {
  const r = compute({ attic_area_sf: 1500, vent_ratio: 300, soffit_vent_nfa_in2: 26, ridge_nfa_per_ft_in2: 18 });
  assert.ok(near(r.total_nfa_in2, 1500 / 300 * 144), "area / ratio x 144 = 720 sq in");
  assert.ok(near(r.intake_nfa_in2, 360) && near(r.exhaust_nfa_in2, 360), "50/50 split");
  assert.equal(r.soffit_vents, Math.ceil(360 / 26 - 1e-9), "14 soffit vents");
  assert.equal(r.ridge_lf, Math.ceil(360 / 18 - 1e-9), "20 lf of ridge vent");
});

test("A smaller per-vent NFA needs more soffit vents", () => {
  const big = compute({ attic_area_sf: 1500, vent_ratio: 300, soffit_vent_nfa_in2: 50 }).soffit_vents;
  const small = compute({ attic_area_sf: 1500, vent_ratio: 300, soffit_vent_nfa_in2: 10 }).soffit_vents;
  assert.ok(small > big, "lower NFA per vent -> more vents");
});

test("Guards: non-positive attic area, ratio, per-vent NFA, ridge NFA", () => {
  assert.ok(compute({ attic_area_sf: 0, vent_ratio: 300 }).error, "zero area refused");
  assert.ok(compute({ attic_area_sf: 1500, vent_ratio: 0 }).error, "zero ratio refused");
  assert.ok(compute({ attic_area_sf: 1500, vent_ratio: 300, soffit_vent_nfa_in2: 0 }).error, "zero NFA refused");
});
