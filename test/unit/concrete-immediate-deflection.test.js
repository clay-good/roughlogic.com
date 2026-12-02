// Concrete immediate deflection (ACI 318-19 §24.2.3): value-pin (calc-concrete.js).
//
// computeConcreteImmediateDeflection is the elastic deflection delta =
// K*w*L^4/(Ec*Ie) with a concentrated-load term Kp*P*L^3/(Ec*Ie) by
// superposition; Ec = 57000*sqrt(f'c) (§19.2.2.1) and K is the support/loading
// coefficient (5/384 simple UDL, 1/384 fixed, 1/185 propped, 1/8 cantilever).
// Only the generic bounds sweeps drove it; no test pinned the values. They are
// the elastic-beam and ACI formulas, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeConcreteImmediateDeflection } from "../../calc-concrete.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const base = { ie_in4: 4662, fc_psi: 4000, w_klf: 0.8, span_ft: 24, support: "simple_udl" };

test("Modulus Ec = 57000*sqrt(f'c) (in ksi)", () => {
  const r = computeConcreteImmediateDeflection(base);
  assert.ok(near(r.ec_ksi, 57000 * Math.sqrt(4000) / 1000), "Ec = 57000 sqrt(f'c)/1000 ksi");
  assert.ok(Math.abs(r.ec_ksi - 3605) < 1, `~3,605 ksi, got ${r.ec_ksi}`);
});

test("UDL deflection delta = (5/384)*w*L^4/(Ec*Ie) for the simple span", () => {
  const r = computeConcreteImmediateDeflection(base);
  const ec = 57000 * Math.sqrt(4000) / 1000, w_kin = 0.8 / 12, L = 24 * 12;
  assert.equal(r.coefficient, 5 / 384, "simple-UDL K = 5/384");
  assert.ok(near(r.immediate_defl_in, (5 / 384) * w_kin * Math.pow(L, 4) / (ec * 4662)), "delta = K w L^4/(Ec Ie)");
  // ~0.355 in for this 24 ft service beam.
  assert.ok(Math.abs(r.immediate_defl_in - 0.355) < 0.005, `~0.355 in, got ${r.immediate_defl_in}`);
  assert.ok(near(r.span_over_defl, L / r.immediate_defl_in), "L/delta");
});

test("The support/loading coefficient K matches each case", () => {
  const k = (s) => computeConcreteImmediateDeflection({ ...base, support: s }).coefficient;
  assert.equal(k("simple_udl"), 5 / 384);
  assert.equal(k("fixed_udl"), 1 / 384);
  assert.equal(k("propped_udl"), 1 / 185);
  assert.equal(k("cantilever_udl"), 1 / 8);
});

test("A concentrated load adds Kp*P*L^3/(Ec*Ie) by superposition (1/48 simple midspan)", () => {
  const ec = 57000 * Math.sqrt(4000) / 1000, L = 24 * 12;
  const withP = computeConcreteImmediateDeflection({ ...base, point_load_kip: 10 });
  const udlOnly = computeConcreteImmediateDeflection(base);
  assert.ok(near(withP.point_defl_in, (1 / 48) * 10 * Math.pow(L, 3) / (ec * 4662)), "Kp P L^3/(Ec Ie)");
  assert.ok(near(withP.immediate_defl_in, udlOnly.immediate_defl_in + withP.point_defl_in), "UDL + point by superposition");
});

test("Invalid inputs are refused", () => {
  assert.ok(computeConcreteImmediateDeflection({ ...base, ie_in4: 0 }).error, "Ie <= 0");
  assert.ok(computeConcreteImmediateDeflection({ ...base, fc_psi: 0 }).error, "f'c <= 0");
  assert.ok(computeConcreteImmediateDeflection({ ...base, span_ft: 0 }).error, "span <= 0");
  assert.ok(computeConcreteImmediateDeflection({ ie_in4: 4662, fc_psi: 4000, w_klf: 0, point_load_kip: 0, span_ft: 24 }).error, "no load");
  assert.ok(computeConcreteImmediateDeflection({ ...base, support: "truss" }).error, "bad support case");
});
