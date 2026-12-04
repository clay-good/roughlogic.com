// Subgrade CBR cover thickness (Corps of Engineers): value-pin (calc-civil.js).
//
// computeSubgradeCbrThickness: base cover = sqrt(P (1/(8.1 CBR) - 1/(pi tire_psi))), scaled by the coverage
//   factor alpha = 0.23 log10(coverages) + 0.15; resilient modulus = 1500 CBR. Only the generic sweeps drove
//   it. The relation is authored here from the Corps method, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSubgradeCbrThickness as compute } from "../../calc-civil.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("CBR 5, 9000 lb wheel, 80 psi, 5000 coverages -> alpha 1.001, 13.66 in cover, Mr 7500 psi", () => {
  const r = compute({ cbr_pct: 5, wheel_load_lb: 9000, tire_pressure_psi: 80, coverages: 5000 });
  const bracket = 1 / (8.1 * 5) - 1 / (Math.PI * 80);
  const base = Math.sqrt(9000 * bracket);
  const alpha = 0.23 * Math.log10(5000) + 0.15;
  assert.ok(near(r.alpha_factor, alpha), "0.23 log10(coverages) + 0.15");
  assert.ok(near(r.thickness_in, alpha * base), "alpha x sqrt(P bracket) = 13.66 in");
  assert.ok(near(r.resilient_modulus_psi, 1500 * 5), "1500 CBR = 7500 psi");
});

test("Ten times the coverages needs only ~a quarter more rock (log growth)", () => {
  const few = compute({ cbr_pct: 5, wheel_load_lb: 9000, tire_pressure_psi: 80, coverages: 5000 }).thickness_in;
  const many = compute({ cbr_pct: 5, wheel_load_lb: 9000, tire_pressure_psi: 80, coverages: 50000 }).thickness_in;
  assert.ok(many / few < 1.3, "logarithmic, not linear, in passes");
});

test("A CBR below the practical floor of 3 is flagged as a subgrade problem, not more rock", () => {
  const r = compute({ cbr_pct: 2, wheel_load_lb: 9000, tire_pressure_psi: 80, coverages: 5000 });
  assert.equal(r.needs_improvement, true, "CBR 2 < 3 floor");
});

test("Guards: non-positive CBR/wheel/tire, geosynthetic reduction >= 100%", () => {
  assert.ok(compute({ cbr_pct: 0, wheel_load_lb: 9000, tire_pressure_psi: 80 }).error, "zero CBR refused");
  assert.ok(compute({ cbr_pct: 5, wheel_load_lb: 9000, tire_pressure_psi: 80, geosynthetic_reduction_pct: 100 }).error, "100% reduction refused");
});
