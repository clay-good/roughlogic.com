// NDS single-shear bolt yield-limit value: value-pin (calc-construction.js).
//
// computeWoodBoltConnection returns the NDS Table 12.3.1A single-shear reference
// lateral value Z (minimum of modes Im, Is, II, IIIm, IIIs, IV), with the dowel
// bearing strengths Fe|| = 11,200*G and Fe_perp = 6,100*G^1.45/sqrt(D) (NDS
// 12.3.3) blended by Hankinson, and the reduction terms with Ktheta = 1 +
// 0.25*(theta/90). Only the generic sweeps drove it. The anchor is AWC Design
// Aid No. 1 Example 1 (201 lb, mode IV); the constants are the NDS values.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeWoodBoltConnection } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("AWC Design Aid No. 1 Example 1 reproduces at 201 lb, mode IV", () => {
  // 3/8 in lag, root diameter 0.265 in, 1-1/2 in side member, 3 in into the main,
  // G = 0.50, Fyb = 45,000 psi, load parallel to grain.
  const r = computeWoodBoltConnection({ d_in: 0.265, lm_in: 3, ls_in: 1.5, gm: 0.50, gs: 0.50, fyb_psi: 45000, theta_deg: 0 });
  assert.equal(r.governing_mode, "IV", "mode IV governs");
  assert.ok(near(r.z_lb, 201.13211136142118, 1e-6), "Z = 201 lb (AWC Design Aid No. 1)");
});

test("Dowel bearing parallel to grain is Fe|| = 11,200*G", () => {
  const r = computeWoodBoltConnection({ d_in: 0.5, lm_in: 3.5, ls_in: 1.5, gm: 0.50, gs: 0.50, fyb_psi: 45000, theta_deg: 0 });
  assert.ok(near(r.fem_psi, 11200 * 0.5), "Fem = 11,200 * 0.50");
  assert.ok(near(r.fem_psi, 5600), "5600 psi");
  assert.ok(near(r.fes_psi, 5600), "Fes equal when Gs = Gm");
  assert.ok(near(r.re, 1), "Re = Fem/Fes = 1");
  assert.ok(near(r.rt, 3.5 / 1.5), "Rt = lm/ls");
});

test("Dowel bearing perpendicular is Fe_perp = 6,100*G^1.45/sqrt(D)", () => {
  const r = computeWoodBoltConnection({ d_in: 0.5, lm_in: 3.5, ls_in: 1.5, gm: 0.50, gs: 0.50, fyb_psi: 45000, theta_deg: 90 });
  assert.ok(near(r.fem_psi, (6100 * Math.pow(0.5, 1.45)) / Math.sqrt(0.5)), "Hankinson collapses to Fe_perp at 90 deg");
  assert.ok(near(r.fem_psi, 3157.5580177162014, 1e-6), "~3158 psi");
});

test("Ktheta = 1 + 0.25*(theta/90)", () => {
  assert.ok(near(computeWoodBoltConnection({ d_in: 0.5, lm_in: 3.5, ls_in: 1.5, theta_deg: 0 }).ktheta, 1.0), "1.0 at 0 deg");
  assert.ok(near(computeWoodBoltConnection({ d_in: 0.5, lm_in: 3.5, ls_in: 1.5, theta_deg: 45 }).ktheta, 1.125), "1.125 at 45 deg");
  assert.ok(near(computeWoodBoltConnection({ d_in: 0.5, lm_in: 3.5, ls_in: 1.5, theta_deg: 90 }).ktheta, 1.25), "1.25 at 90 deg");
});

test("Z is the minimum of the six yield modes, and the 1/2 in example is IIIs", () => {
  const r = computeWoodBoltConnection({ d_in: 0.5, lm_in: 3.5, ls_in: 1.5, gm: 0.50, gs: 0.50, fyb_psi: 45000, theta_deg: 0 });
  const least = Math.min(r.z_im, r.z_is, r.z_ii, r.z_iiim, r.z_iiis, r.z_iv);
  assert.ok(near(r.z_lb, least), "Z is the controlling (smallest) mode");
  assert.equal(r.governing_mode, "IIIs", "mode IIIs governs this case");
  assert.ok(near(r.z_lb, 614.8411400301709, 1e-6), "Z = 614.8 lb");
});

test("Bolts outside 1/4 to 1 in and bad angles are refused", () => {
  assert.ok(computeWoodBoltConnection({ d_in: 0.2, lm_in: 3.5, ls_in: 1.5 }).error, "below 1/4 in refused");
  assert.ok(computeWoodBoltConnection({ d_in: 1.25, lm_in: 3.5, ls_in: 1.5 }).error, "above 1 in refused");
  assert.ok(computeWoodBoltConnection({ d_in: 0.5, lm_in: 3.5, ls_in: 1.5, theta_deg: 120 }).error, "angle over 90 refused");
});
