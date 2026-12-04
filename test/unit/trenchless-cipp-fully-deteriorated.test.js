// CIPP liner thickness, fully deteriorated: value-pin (calc-trenchless.js).
//
// computeCippFullyDeteriorated: ASTM F1216 X1 standalone-pipe loads -- water = Hw x 62.4 / 144;
//   buoyancy factor = max(0.67, 1 - 0.33 Hw/Hs); soil = gamma Hs B / 144; total = water + soil +
//   live; ovality factor C = ((1-q)/(1+q)^2)^3; stiffness thickness = D cbrt(1.116/E_init). The
//   governing thickness is the thickest of the four checks. Authored from F1216 X1, not the code.
//   Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCippFullyDeteriorated as compute } from "../../calc-trenchless.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("24 in host, 3% ovality, 10 ft cover, 8 ft head, gamma 120, live 2 psi", () => {
  const r = compute({ host_id_in: 24, ovality_pct: 3, soil_cover_ft: 10, groundwater_head_ft: 8, soil_unit_weight_pcf: 120, live_load_psi: 2, soil_modulus_psi: 1000, long_term_modulus_psi: 125000, initial_modulus_psi: 250000, long_term_flexural_strength_psi: 4000, enhancement_factor: 7, safety_factor: 2 });
  const B = Math.max(0.67, 1 - 0.33 * 8 / 10);
  assert.ok(near(r.water_psi, 8 * 62.4 / 144), "head pressure ~ 3.467 psi");
  assert.ok(near(r.buoyancy_factor, B), "1 - 0.33 Hw/Hs = 0.736");
  assert.ok(near(r.soil_psi, 120 * 10 * B / 144), "gamma Hs B / 144 ~ 6.133 psi");
  assert.ok(near(r.total_load_psi, 8 * 62.4 / 144 + 120 * 10 * B / 144 + 2), "water + soil + live = 11.6 psi");
  assert.ok(near(r.elastic_support, 1 / (1 + 4 * Math.exp(-0.065 * 10))), "~ 0.3238");
  assert.ok(near(r.ovality_factor, Math.pow((1 - 0.03) / Math.pow(1.03, 2), 3)), "~ 0.7643");
  assert.ok(near(r.stiffness_thickness_in, 24 * Math.cbrt(1.116 / 250000)), "D cbrt(1.116/E_init) ~ 0.395 in");
  assert.ok(near(r.thickness_in, r.load_thickness_in), "the soil/water/live term governs this shallow loaded case");
  assert.equal(r.governs, "X1.3 soil, water and live load");
  assert.ok(near(r.dimension_ratio, 24 / r.thickness_in), "D/t");
});
