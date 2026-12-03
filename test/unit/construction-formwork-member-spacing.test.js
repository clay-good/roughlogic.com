// Formwork member spacing (ACI 347 continuous beam): value-pin (calc-construction.js).
//
// computeFormworkMemberSpacing sizes the support spacing a formwork member can
// carry, analyzing it as a continuous beam over three or more equal spans (the
// standard ACI 347 approach) with the three EXACT coefficients for that case:
// maximum moment wL^2/10 (span L = sqrt(10 Fb S / w)), maximum shear 0.6 wL with
// capacity (2/3) Fv b d (span L = capacity / 0.6w), and maximum end-span deflection
// wL^4 / (145 EI) (span L = cbrt(145 EI / (w k))); the smallest governs. Only the
// generic sweeps drove it. The three coefficients and the section properties are
// the exact beam results, authored here from first principles, not read from code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeFormworkMemberSpacing } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

const EX = { pressure_psf: 600, tributary_in: 12, width_b_in: 1.5, depth_d_in: 3.5, fb_psi: 1000, fv_psi: 180, e_psi: 1600000, deflection_denominator: 360 };

test("Line load w = pressure x tributary / 144 (lb/in), and w_plf = w x 12", () => {
  const r = computeFormworkMemberSpacing(EX);
  assert.ok(near(r.w_lb_per_in, 600 * 12 / 144), "50 lb/in");
  assert.ok(near(r.w_lb_per_in, 50), "50 lb/in");
  assert.ok(near(r.w_plf, 50 * 12), "600 lb/ft");
});

test("Section properties: S = b d^2 / 6, I = b d^3 / 12, A = b d", () => {
  const r = computeFormworkMemberSpacing(EX);
  assert.ok(near(r.section_modulus_in3, 1.5 * 3.5 * 3.5 / 6), "S = 3.0625 in^3");
  assert.ok(near(r.section_modulus_in3, 3.0625), "3.0625 in^3");
  assert.ok(near(r.moment_inertia_in4, 1.5 * Math.pow(3.5, 3) / 12), "I = 5.359375 in^4");
  assert.ok(near(r.area_in2, 1.5 * 3.5), "A = 5.25 in^2");
});

test("Bending span L = sqrt(10 Fb S / w), and it develops exactly Fb S at wL^2/10", () => {
  const r = computeFormworkMemberSpacing(EX);
  assert.ok(near(r.span_bending_in, Math.sqrt(10 * 1000 * r.section_modulus_in3 / 50)), "L = sqrt(10 Fb S / w)");
  assert.ok(near(r.span_bending_in, 24.748737341529164), "~24.75 in");
  // Self-consistency: the moment wL^2/10 at that span equals the capacity Fb S.
  assert.ok(near(50 * r.span_bending_in * r.span_bending_in / 10, 1000 * r.section_modulus_in3), "wL^2/10 = Fb S");
});

test("Shear span L = (2/3 Fv b d) / (0.6 w); shear governs this short deep member", () => {
  const r = computeFormworkMemberSpacing(EX);
  assert.ok(near(r.shear_capacity_lb, (2 / 3) * 180 * r.area_in2), "capacity = 2/3 Fv A = 630 lb");
  assert.ok(near(r.shear_capacity_lb, 630), "630 lb");
  assert.ok(near(r.span_shear_in, 630 / (0.6 * 50)), "L = capacity / 0.6w = 21 in");
  assert.ok(near(r.span_shear_in, 21), "21 in");
  assert.equal(r.governing, "shear", "shear is the least of the three spans");
  assert.ok(near(r.max_spacing_in, 21), "governing spacing = 21 in");
});

test("Deflection span L = cbrt(145 EI / (w x denominator))", () => {
  const r = computeFormworkMemberSpacing(EX);
  assert.ok(near(r.span_deflection_in, Math.cbrt(145 * 1600000 * r.moment_inertia_in4 / (50 * 360))), "cbrt(145 EI / w k)");
  assert.ok(near(r.span_deflection_in, 41.03078965998637), "~41 in (not governing here)");
});

test("The max spacing is the least of the three spans", () => {
  const r = computeFormworkMemberSpacing(EX);
  assert.ok(near(r.max_spacing_in, Math.min(r.span_bending_in, r.span_shear_in, r.span_deflection_in)), "least span governs");
});

test("Non-positive inputs are refused", () => {
  assert.ok(computeFormworkMemberSpacing({ ...EX, pressure_psf: 0 }).error, "zero pressure refused");
  assert.ok(computeFormworkMemberSpacing({ ...EX, depth_d_in: 0 }).error, "zero depth refused");
  assert.ok(computeFormworkMemberSpacing({ ...EX, fv_psi: 0 }).error, "zero Fv refused");
  assert.ok(computeFormworkMemberSpacing({ ...EX, deflection_denominator: 0 }).error, "zero deflection denominator refused");
});
