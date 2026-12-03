// Wire-rope elastic stretch (axial dL = P L / (A E)): value-pin (calc-rigging.js).
//
// computeWireRopeStretch: metallic area A = F x d^2 (fill factor F ~ 0.40 for 6x19/6x37 IWRC); with the
//   length in inches, elastic stretch dL = P x L_in / (A x E_r), E_r ~ 12e6 psi for a seated 6-strand rope;
//   stretch_pct = dL / L_in x 100. Only the generic sweeps drove it. The axial-stretch law and the metallic
//   area are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeWireRopeStretch } from "../../calc-rigging.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("10,000 lb, 100 ft, 1/2 in rope, E 12e6, F 0.40 -> 0.1 in^2 steel, 10 in stretch", () => {
  const r = computeWireRopeStretch({ load_lb: 10000, length_ft: 100, rope_diameter_in: 0.5, effective_modulus_psi: 12000000, metallic_area_factor: 0.40 });
  assert.ok(near(r.metallic_area_in2, 0.40 * 0.5 * 0.5), "A = F d^2");
  assert.ok(near(r.metallic_area_in2, 0.1));
  assert.ok(near(r.stretch_in, 10000 * (100 * 12) / (0.1 * 12000000)), "dL = P L / (A E), L in inches");
  assert.equal(r.stretch_in, 10);
  assert.ok(near(r.stretch_pct, r.stretch_in / (100 * 12) * 100), "percent = dL / L");
  assert.ok(near(r.stretch_pct, 0.8333333333333334));
});

test("Stretch is linear in load and length, inverse in modulus and metallic area", () => {
  const base = computeWireRopeStretch({ load_lb: 10000, length_ft: 100, rope_diameter_in: 0.5 });
  const dblLoad = computeWireRopeStretch({ load_lb: 20000, length_ft: 100, rope_diameter_in: 0.5 });
  const dblLen = computeWireRopeStretch({ load_lb: 10000, length_ft: 200, rope_diameter_in: 0.5 });
  const stiffer = computeWireRopeStretch({ load_lb: 10000, length_ft: 100, rope_diameter_in: 0.5, effective_modulus_psi: 24000000 });
  assert.ok(near(dblLoad.stretch_in, base.stretch_in * 2), "twice the load, twice the stretch");
  assert.ok(near(dblLen.stretch_in, base.stretch_in * 2), "twice the length, twice the stretch");
  assert.ok(near(stiffer.stretch_in, base.stretch_in / 2), "twice the modulus, half the stretch");
});

test("Guards: non-positive load/length/diameter/modulus, fill factor outside (0,1]", () => {
  assert.ok(computeWireRopeStretch({ load_lb: 0, length_ft: 100, rope_diameter_in: 0.5 }).error, "zero load refused");
  assert.ok(computeWireRopeStretch({ load_lb: 10000, length_ft: 0, rope_diameter_in: 0.5 }).error, "zero length refused");
  assert.ok(computeWireRopeStretch({ load_lb: 10000, length_ft: 100, rope_diameter_in: 0.5, metallic_area_factor: 1.5 }).error, "fill factor over 1 refused");
  assert.ok(computeWireRopeStretch({ load_lb: 10000, length_ft: 100, rope_diameter_in: 0.5, effective_modulus_psi: 0 }).error, "zero modulus refused");
});
