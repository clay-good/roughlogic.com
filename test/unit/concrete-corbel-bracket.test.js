// ACI 318-19 corbel / bracket: value-pin (calc-concrete.js).
//
// computeConcreteCorbelBracket is ACI 318-19 16.5: Nuc floored at 0.2*Vu, the
// shear-friction steel Avf = Vu/(0.75*mu*min(fy,60000)), the flexure path
// Af+An and shear-friction path (2/3)Avf+An, the 16.5.5.1 minimum
// Asc,min = 0.04*(f'c/fy)*b*d, the primary steel = greatest of those, closed
// stirrups Ah = 0.5*(Asc-An), and the shear cap phiVn = 0.75*min(0.2*f'c,
// 480+0.08*f'c, 1600)*b*d. Only the generic bounds sweeps drove it; no test
// pinned the values. These are the ACI 16.5 equations, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeConcreteCorbelBracket } from "../../calc-concrete.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

const EX = { factored_shear_lb: 40000, horiz_tension_lb: 0, shear_span_av_in: 5, eff_depth_d_in: 14, height_h_in: 16, width_b_in: 12, fc_psi: 4000, fy_psi: 60000, friction_mu: 1.4 };

test("Example corbel: all three paths and the governing steel", () => {
  const r = computeConcreteCorbelBracket(EX);
  assert.ok(near(r.nuc_lb, 0.2 * 40000), "Nuc floored at 0.2 Vu = 8000 lb");
  assert.ok(near(r.avf_in2, 40000 / (0.75 * 1.4 * 60000)), "Avf = Vu/(0.75 mu fy)");
  const mu_lbin = 40000 * 5 + 8000 * (16 - 14);
  const af = mu_lbin / (0.75 * 60000 * 0.85 * 14);
  const an = 8000 / (0.75 * 60000);
  assert.ok(near(r.af_in2, af), "Af = Mu/(0.75 fy 0.85 d)");
  assert.ok(near(r.an_in2, an), "An = Nuc/(0.75 fy)");
  assert.ok(near(r.flex_path, af + an), "flexure path = Af + An");
  assert.ok(near(r.sf_path, (2 / 3) * r.avf_in2 + an), "shear-friction path = (2/3)Avf + An");
  assert.ok(near(r.asc_min_in2, 0.04 * (4000 / 60000) * 12 * 14), "Asc,min = 0.04(f'c/fy)bd");
  assert.ok(near(r.asc_in2, Math.max(r.flex_path, r.sf_path, r.asc_min_in2)), "Asc = greatest path");
  assert.equal(r.governing_path, "shear-friction + tension", "shear-friction governs here");
  assert.ok(Math.abs(r.asc_in2 - 0.601) < 0.001, `Asc ~0.601 in^2, got ${r.asc_in2}`);
  assert.ok(near(r.ah_in2, 0.5 * (r.asc_in2 - an)), "Ah = 0.5(Asc - An)");
  assert.ok(near(r.ah_zone_in, (2 / 3) * 14), "stirrups within 2d/3");
});

test("The shear cap is phiVn = 0.75 min(0.2 f'c, 480+0.08 f'c, 1600) b d", () => {
  const r = computeConcreteCorbelBracket(EX);
  // f'c=4000: min(800, 800, 1600) = 800
  assert.ok(near(r.phi_vn_lb, 0.75 * 800 * 12 * 14), "phiVn = 100,800 lb");
  assert.equal(r.shear_ok, true, "Vu 40,000 <= 100,800");
  // at very high f'c the 1600 psi ceiling governs the cap
  const hi = computeConcreteCorbelBracket({ ...EX, fc_psi: 15000 });
  assert.ok(near(hi.phi_vn_lb, 0.75 * 1600 * 12 * 14), "1600 psi ceiling governs at f'c=15,000");
});

test("fy is capped at 60,000 psi in the shear-friction steel", () => {
  const r = computeConcreteCorbelBracket({ ...EX, fy_psi: 100000 });
  assert.ok(near(r.avf_in2, 40000 / (0.75 * 1.4 * 60000)), "Avf uses fy capped at 60 ksi, not 100");
});

test("An entered Nuc above 0.2 Vu is used directly", () => {
  const r = computeConcreteCorbelBracket({ ...EX, horiz_tension_lb: 15000 });
  assert.ok(near(r.nuc_lb, 15000), "Nuc = entered value when above the 0.2 Vu floor");
});

test("A lightly loaded, wide corbel is governed by the 0.04(f'c/fy)bd minimum", () => {
  const r = computeConcreteCorbelBracket({ factored_shear_lb: 5000, horiz_tension_lb: 0, shear_span_av_in: 2, eff_depth_d_in: 20, height_h_in: 22, width_b_in: 20, fc_psi: 4000, fy_psi: 60000, friction_mu: 1.4 });
  assert.ok(near(r.asc_min_in2, 0.04 * (4000 / 60000) * 20 * 20), "Asc,min floor");
  assert.equal(r.governing_path, "the 0.04 (f'c/fy) b d minimum", "minimum governs");
  assert.ok(near(r.asc_in2, r.asc_min_in2), "Asc = the floor");
});

test("Out-of-range and invalid inputs are refused", () => {
  assert.ok(computeConcreteCorbelBracket({ ...EX, shear_span_av_in: 20 }).error, "av > d outside corbel range");
  assert.ok(computeConcreteCorbelBracket({ ...EX, horiz_tension_lb: 50000 }).error, "Nuc > Vu outside 16.5.1.1");
  assert.ok(computeConcreteCorbelBracket({ ...EX, height_h_in: 10 }).error, "h < d");
  assert.ok(computeConcreteCorbelBracket({ ...EX, factored_shear_lb: 0 }).error, "Vu <= 0");
});
