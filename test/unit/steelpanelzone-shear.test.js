// AISC panel-zone shear strength: value-pin (calc-steelpanelzone.js).
//
// computeSteelPanelZoneShear: AISC 360 Eq. J10-9 (basic) Rn = 0.60 Fy dc tw, with the flange-stiffened bonus
//   Eq. J10-11 Rn = 0.60 Fy dc tw [1 + 3 bcf tcf^2 / (db dc tw)] only when panel-zone deformation is in the
//   analysis; phi = 0.90. Joint demand = Mf / (db - tf) - Vcol. Expected values authored from the published
//   equations, not read from the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSteelPanelZoneShear as compute } from "../../calc-steelpanelzone.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("basic J10-9 strength when deformation is not in the analysis", () => {
  const r = compute({ fy_ksi: 50, col_depth_dc_in: 14, col_web_tw_in: 0.5, col_flange_bcf_in: 14.5, col_flange_tcf_in: 0.9, beam_depth_db_in: 24, beam_flange_tf_in: 0.9, demand_moment_kin: 5000, col_shear_kip: 40, pz_in_analysis: "no" });
  assert.ok(near(r.rn_basic_kip, 0.60 * 50 * 14 * 0.5), "0.60 Fy dc tw = 210 kip");
  assert.ok(near(r.phi_rn_kip, 0.90 * 210), "phi Rn = 189 kip (basic governs)");
  assert.ok(near(r.demand_kip, 5000 / (24 - 0.9) - 40), "Mf/(db - tf) - Vcol = 176.45 kip");
  assert.equal(r.doubler, false, "176.45 < 189, no doubler");
});

test("the J10-11 flange bonus applies only when deformation is modeled", () => {
  const r = compute({ fy_ksi: 50, col_depth_dc_in: 14, col_web_tw_in: 0.5, col_flange_bcf_in: 14.5, col_flange_tcf_in: 0.9, beam_depth_db_in: 24, beam_flange_tf_in: 0.9, demand_moment_kin: 5000, col_shear_kip: 40, pz_in_analysis: "yes" });
  const bonus = 1 + 3 * 14.5 * 0.9 * 0.9 / (24 * 14 * 0.5);
  assert.ok(near(r.bonus, bonus), "1 + 3 bcf tcf^2 / (db dc tw)");
  assert.ok(near(r.rn_pz_kip, 210 * bonus), "bonus applied to the basic strength");
  assert.ok(near(r.phi_rn_kip, 0.90 * 210 * bonus), "phi Rn with the bonus = 228.64 kip");
});
