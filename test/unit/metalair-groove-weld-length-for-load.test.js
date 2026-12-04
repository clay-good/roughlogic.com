import test from "node:test";
import assert from "node:assert/strict";
import { computeGrooveWeldLengthForLoad as compute } from "../../calc-metalair.js";

// Expected values authored from AISC 360 Chapter J for groove-weld shear. The
// design shear stress times the effective throat gives the strength per inch, and
// the required length is the load divided by that.
//   PJP weld metal: ASD = 0.30 Fexx; LRFD = 0.75 x 0.60 Fexx.
//   CJP (shear case, base metal, Table J2.5): ASD = min(0.60 Fy/1.50, 0.60 Fu/2.00).
// Fexx = 70 ksi for an E70 electrode.
const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("PJP, E70, 0.25 in throat, 10,000 lb, ASD", () => {
  const r = compute({ applied_load_lb: 10000, weld_type: "PJP", effective_throat_in: 0.25, electrode: "E70", method: "ASD" });
  assert.equal(r.F_Exx_ksi, 70);
  assert.ok(near(r.stress_ksi, 0.30 * 70)); // 21 ksi
  assert.ok(near(r.strength_per_in_lb, 21 * 1000 * 0.25)); // 5250 lb/in
  assert.ok(near(r.required_length_in, 10000 / (21 * 1000 * 0.25))); // 1.905 in
});

test("PJP LRFD uses 0.75 x 0.60 Fexx, a shorter weld than ASD", () => {
  const r = compute({ applied_load_lb: 10000, weld_type: "PJP", effective_throat_in: 0.25, electrode: "E70", method: "LRFD" });
  assert.ok(near(r.stress_ksi, 0.75 * 0.60 * 70)); // 31.5 ksi
  assert.ok(near(r.required_length_in, 10000 / (31.5 * 1000 * 0.25))); // 1.270 in
});

test("CJP shear, ASD, is governed by the base metal Fy term", () => {
  const r = compute({ applied_load_lb: 10000, weld_type: "CJP", base_thickness_in: 0.5, method: "ASD", base_fy_ksi: 36, base_fu_ksi: 58 });
  assert.equal(r.throat_in, 0.5); // the thinner part thickness
  assert.ok(near(r.stress_ksi, Math.min(0.60 * 36 / 1.50, 0.60 * 58 / 2.00))); // min(14.4, 17.4) = 14.4 ksi
  assert.ok(near(r.required_length_in, 10000 / (14.4 * 1000 * 0.5))); // 1.389 in
});
