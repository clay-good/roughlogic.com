import test from "node:test";
import assert from "node:assert/strict";
import { computeShearwallDeflection as compute } from "../../calc-lateral.js";

// Expected values authored from the SDPWS four-term shear-wall deflection, Eq 4.3-1
// (a calibrated, unit-specific form): bending = 8 v h^3 / (E A b), shear =
// v h / (1000 Ga), anchorage slip = h da / b, and the total is their sum. Units:
// v plf, h/b ft, E psi, A in^2, Ga kips/in, da in -> delta in. Drift ratio is
// delta over the wall height in inches.
const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("a 10 ft tall, 8 ft long wall at 400 plf", () => {
  const v = 400, h = 10, b = 8, E = 1.6e6, A = 4, Ga = 20, da = 0.1;
  const r = compute({ v_plf: 400, h_ft: 10, b_ft: 8, e_psi: 1600000, a_in2: 4, ga_kin: 20, da_in: 0.1 });
  assert.ok(near(r.bend_in, 8 * v * h ** 3 / (E * A * b))); // 0.0625 in
  assert.ok(near(r.shear_in, v * h / (1000 * Ga))); // 0.2 in
  assert.ok(near(r.anchor_in, h * da / b)); // 0.125 in
  assert.ok(near(r.delta_in, 0.0625 + 0.2 + 0.125)); // 0.3875 in
  assert.ok(near(r.drift_ratio, r.delta_in / (h * 12))); // 0.00323
});
