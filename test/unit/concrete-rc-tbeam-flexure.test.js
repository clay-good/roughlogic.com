// ACI 318-19 T-beam flexure: value-pin (calc-concrete.js).
//
// computeRcTBeamFlexure resolves a singly-reinforced T-beam: the trial block
// a = As*fy/(0.85*f'c*be). If a <= hf the section is rectangular of width be
// (Mn = As*fy*(d-a/2)); if a > hf the overhanging flange carries
// Asf = 0.85*f'c*(be-bw)*hf/fy at lever d-hf/2 and the web balances the rest
// (Asw = As-Asf, a = Asw*fy/(0.85*f'c*bw)). phi follows 21.2.2. The effective
// flange width is delegated to computeTBeamEffectiveFlangeWidth. Only the
// generic bounds sweeps drove it; no test pinned the values. These are the ACI
// 22.2.2.4.1 / 6.3.2 equations, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeRcTBeamFlexure, computeTBeamEffectiveFlangeWidth } from "../../calc-concrete.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("True T action: block runs past the flange, flange + web couples", () => {
  const r = computeRcTBeamFlexure({ fc_psi: 4000, fy_psi: 60000, as_in2: 8.0, bw_in: 12, hf_in: 3, d_in: 24, ln_in: 240, sw_in: 24, beam_type: "interior", mu_kipft: 700 });
  // be from 6.3.2: min(8*3, 24/2, 240/8) = 12 overhang -> be = 12 + 2*12 = 36
  assert.ok(near(r.be_in, 36), "be = 36 in from 6.3.2");
  assert.equal(r.be_source, "6.3.2", "flange width delegated");
  assert.equal(r.t_action, true, "a_trial 3.92 > hf 3 -> true T");
  assert.ok(near(r.asf_in2, 0.85 * 4000 * (36 - 12) * 3 / 60000), "Asf = 0.85 f'c (be-bw) hf / fy");
  assert.ok(near(r.asf_in2, 4.08), "Asf = 4.08 in^2");
  assert.ok(near(r.asw_in2, 8.0 - r.asf_in2), "Asw = As - Asf");
  assert.ok(near(r.a_in, r.asw_in2 * 60000 / (0.85 * 4000 * 12)), "web block a = Asw fy/(0.85 f'c bw)");
  const mn = (r.asf_in2 * 60000 * (24 - 3 / 2) + r.asw_in2 * 60000 * (24 - r.a_in / 2)) / 1000 / 12;
  assert.ok(near(r.mn_kipft, mn), "Mn = Asf fy(d-hf/2) + Asw fy(d-a/2)");
  assert.ok(Math.abs(r.mn_kipft - 872.9) < 0.5, `Mn ~872.9 kip-ft, got ${r.mn_kipft}`);
  assert.ok(near(r.phi, 0.90), "tension-controlled phi 0.90");
  assert.ok(near(r.phi_mn_kipft, 0.90 * r.mn_kipft), "phi Mn");
  assert.ok(near(r.util, 700 / r.phi_mn_kipft), "utilization = Mu/phiMn");
});

test("Rectangular regime: block stays in the flange, matches the rectangular tile", () => {
  const r = computeRcTBeamFlexure({ fc_psi: 4000, fy_psi: 60000, as_in2: 2.0, bw_in: 12, hf_in: 3, d_in: 24, ln_in: 240, sw_in: 24, beam_type: "interior" });
  assert.equal(r.t_action, false, "a_trial ~0.98 < hf 3 -> rectangular");
  assert.ok(near(r.a_in, 2.0 * 60000 / (0.85 * 4000 * r.be_in)), "a = As fy/(0.85 f'c be)");
  assert.ok(near(r.mn_kipft, 2.0 * 60000 * (24 - r.a_in / 2) / 1000 / 12), "Mn = As fy(d-a/2)");
  assert.ok(Math.abs(r.mn_kipft - 235.1) < 0.5, `Mn ~235.1 kip-ft, got ${r.mn_kipft}`);
});

test("Effective flange width is delegated to the 6.3.2 tile", () => {
  const fw = computeTBeamEffectiveFlangeWidth({ bw_in: 12, hf_in: 3, ln_in: 240, sw_in: 24, beam_type: "interior" });
  const r = computeRcTBeamFlexure({ fc_psi: 4000, fy_psi: 60000, as_in2: 8.0, bw_in: 12, hf_in: 3, d_in: 24, ln_in: 240, sw_in: 24, beam_type: "interior" });
  assert.ok(near(r.be_in, fw.be_in), "be matches the standalone 6.3.2 tile");
  assert.equal(r.be_governs, fw.governs, "governing limit echoed");
});

test("An entered flange width overrides the 6.3.2 computation", () => {
  const r = computeRcTBeamFlexure({ fc_psi: 4000, fy_psi: 60000, as_in2: 8.0, bw_in: 12, hf_in: 3, d_in: 24, be_override_in: 40 });
  assert.ok(near(r.be_in, 40), "be = override");
  assert.equal(r.be_source, "override", "source flagged as override");
});

test("Invalid and over-reinforced sections are refused", () => {
  assert.ok(computeRcTBeamFlexure({ fc_psi: 0, fy_psi: 60000, as_in2: 8.0, bw_in: 12, hf_in: 3, d_in: 24, be_override_in: 36 }).error, "f'c <= 0");
  assert.ok(computeRcTBeamFlexure({ fc_psi: 4000, fy_psi: 60000, as_in2: 0, bw_in: 12, hf_in: 3, d_in: 24, be_override_in: 36 }).error, "As <= 0");
  assert.ok(computeRcTBeamFlexure({ fc_psi: 4000, fy_psi: 60000, as_in2: 8.0, bw_in: 12, hf_in: 3, d_in: 2, be_override_in: 36 }).error, "d <= hf");
  // enormous As with a narrow web drives c >= d
  assert.ok(computeRcTBeamFlexure({ fc_psi: 4000, fy_psi: 60000, as_in2: 60, bw_in: 12, hf_in: 3, d_in: 24, be_override_in: 36 }).error, "grossly over-reinforced");
});
