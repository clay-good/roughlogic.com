// CIPP liner thickness, partially deteriorated: value-pin (calc-trenchless.js).
//
// computeCippLinerThickness: ASTM F1216 X1.1 groundwater buckling with nu = 0.3. External
//   pressure = head x 62.4 / 144; ovality factor C = ((1-q)/(1+q)^2)^3; dimension ratio =
//   1 + cbrt(2 K E C / ((1-nu^2) N P)); thickness = D / DR. Authored from F1216 X1.1, not the
//   code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCippLinerThickness as compute } from "../../calc-trenchless.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("24 in host, 2% ovality, 20 ft head, E_L 125000 / E_S 250000, K 7, N 2", () => {
  const r = compute({ host_id_in: 24, ovality_pct: 2, groundwater_head_ft: 20, long_term_modulus_psi: 125000, short_term_modulus_psi: 250000, enhancement_factor: 7, safety_factor: 2, alternative_ovality_pct: 0 });
  const P = 20 * 62.4 / 144;
  const C = Math.pow((1 - 0.02) / Math.pow(1.02, 2), 3);
  const dr = 1 + Math.cbrt(2 * 7 * 125000 * C / ((1 - 0.09) * 2 * P));
  assert.ok(near(r.external_pressure_psi, P), "head x 62.4 / 144 ~ 8.667 psi");
  assert.ok(near(r.ovality_factor, C), "((1-q)/(1+q)^2)^3 ~ 0.8358");
  assert.ok(near(r.dimension_ratio, dr), "~ 46.26");
  assert.ok(near(r.thickness_in, 24 / dr), "D/DR ~ 0.519 in");
});

test("the long-term (creep) modulus demands a thicker liner than short-term", () => {
  const r = compute({ host_id_in: 24, ovality_pct: 2, groundwater_head_ft: 20, long_term_modulus_psi: 125000, short_term_modulus_psi: 250000, enhancement_factor: 7, safety_factor: 2, alternative_ovality_pct: 0 });
  assert.ok(r.thickness_in > r.short_term_thickness_in, "creep penalty is positive");
  assert.ok(r.creep_penalty_pct > 0);
});
