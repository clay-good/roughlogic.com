// Eccentric column secant formula: value-pin (calc-machining.js).
//
// computeColumnSecantFormula is the Beer & Johnston / Shigley secant formula for
// an eccentrically loaded column: sigma_max = (P/A)[1 + (e*c/r^2)*sec((pi/2)
// sqrt(P/Pcr))], y_max = e[sec(...) - 1], with Pcr = pi^2*E*I/(K*L)^2. The load
// at first yield solves sigma_max = Sy, and the safety factor rides on the LOAD.
// Only the generic bounds sweeps drove it; no test pinned the values. They are
// the secant-formula relations and the textbook end-condition K factors, not
// read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeColumnSecantFormula } from "../../calc-machining.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const Pcr = (E, I, K, L) => (Math.PI * Math.PI * E * I) / Math.pow(K * L, 2);
const sec = (P, pcr) => 1 / Math.cos((Math.PI / 2) * Math.sqrt(P / pcr));
// Example: a fixed-free (K=2) column, P below its Euler load.
const base = { load_lbf: 31100, eccentricity_in: 0.75, extreme_fiber_in: 2, modulus_psi: 29000000, yield_strength_psi: 0, moment_of_inertia_in4: 8.0, area_in2: 3.54, length_in: 96, end_condition: "fixed-free" };

test("Theoretical end-condition K factors (pinned 1, fixed-free 2, fixed-fixed 0.5, fixed-pinned 0.7)", () => {
  const k = (end) => computeColumnSecantFormula({ ...base, end_condition: end }).effective_length_factor;
  assert.equal(k("pinned-pinned"), 1.0);
  assert.equal(k("fixed-free"), 2.0);
  assert.equal(k("fixed-fixed"), 0.5);
  assert.equal(k("fixed-pinned"), 0.7);
});

test("Radius of gyration r = sqrt(I/A) and the eccentricity ratio e*c/r^2", () => {
  const r = computeColumnSecantFormula(base);
  assert.ok(near(r.radius_of_gyration_in, Math.sqrt(8.0 / 3.54)), "r = sqrt(I/A)");
  assert.ok(near(r.eccentricity_ratio, 0.75 * 2 / (8.0 / 3.54)), "e c / r^2");
});

test("Euler critical load Pcr = pi^2*E*I/(K*L)^2 and the load ratio", () => {
  const r = computeColumnSecantFormula(base);
  const pcr = Pcr(29000000, 8.0, 2.0, 96);
  assert.ok(near(r.critical_load_lbf, pcr), "Pcr formula");
  assert.ok(Math.abs(r.critical_load_lbf - 62115) < 2, `~62,115 lbf, got ${r.critical_load_lbf}`);
  assert.ok(near(r.load_ratio, 31100 / pcr), "P/Pcr");
});

test("Secant term, mid-height deflection y = e(sec-1), and peak stress (P/A)(1 + ratio*sec)", () => {
  const r = computeColumnSecantFormula(base);
  const pcr = Pcr(29000000, 8.0, 2.0, 96);
  const s = sec(31100, pcr);
  assert.ok(near(r.secant_term, s), "sec((pi/2)sqrt(P/Pcr))");
  assert.ok(near(r.max_deflection_in, 0.75 * (s - 1)), "y = e(sec-1)");
  assert.ok(near(r.max_stress_psi, (31100 / 3.54) * (1 + (0.75 * 2 / (8.0 / 3.54)) * s)), "sigma_max");
});

test("As P approaches Pcr the secant blows up; at/above Pcr the column is refused", () => {
  const pcr = Pcr(29000000, 8.0, 2.0, 96);
  assert.ok(computeColumnSecantFormula({ ...base, load_lbf: Math.ceil(pcr) }).error, "P >= Pcr buckles");
  // Nearer the Euler load the secant (and stress) are larger.
  const low = computeColumnSecantFormula({ ...base, load_lbf: 10000 });
  const high = computeColumnSecantFormula({ ...base, load_lbf: 50000 });
  assert.ok(high.secant_term > low.secant_term, "secant grows toward Pcr");
  assert.ok(high.max_stress_psi > low.max_stress_psi, "peak stress grows toward Pcr");
});

test("Load at first yield: sigma_max(yield_load) = Sy and the factor is on the load", () => {
  const r = computeColumnSecantFormula({ ...base, yield_strength_psi: 36000 });
  assert.ok(r.yield_load_lbf > 0 && r.yield_load_lbf < r.critical_load_lbf, "between 0 and Pcr");
  assert.ok(near(r.yield_load_factor, r.yield_load_lbf / 31100), "factor = yield load / applied load");
  // Self-consistency: re-running at the yield load drives sigma_max to Sy.
  const atYield = computeColumnSecantFormula({ ...base, load_lbf: r.yield_load_lbf, yield_strength_psi: 36000 });
  assert.ok(Math.abs(atYield.max_stress_psi - 36000) < 1, `sigma_max -> Sy, got ${atYield.max_stress_psi}`);
});

test("Invalid inputs are refused", () => {
  assert.ok(computeColumnSecantFormula({ ...base, load_lbf: 0 }).error, "P <= 0");
  assert.ok(computeColumnSecantFormula({ ...base, eccentricity_in: -1 }).error, "e < 0");
  assert.ok(computeColumnSecantFormula({ ...base, area_in2: 0 }).error, "A <= 0");
  assert.ok(computeColumnSecantFormula({ ...base, modulus_psi: 29000 }).error, "E entered as ksi");
  assert.ok(computeColumnSecantFormula({ ...base, end_condition: "free-free" }).error, "bad end condition");
});
