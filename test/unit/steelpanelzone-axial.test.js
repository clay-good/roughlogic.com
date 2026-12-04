// AISC panel-zone shear with column axial load: value-pin (calc-steelpanelzone.js).
//
// computeSteelPanelZoneAxial: AISC 360. Pc = Py = Fy x Ag (LRFD). Without deformation modeled, the strength is
//   reduced only above Pr/Pc = 0.40 by Eq. J10-10 factor (1.4 - Pr/Pc); with deformation modeled the threshold
//   is 0.75 and Eq. J10-12 factor (1.9 - 1.2 Pr/Pc) with the flange bonus. Rn = 0.60 Fy dc tw x bonus x factor,
//   phi = 0.90. Expected values authored from the published equations, not read from the code. Only the generic
//   sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSteelPanelZoneAxial as compute } from "../../calc-steelpanelzone.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("high axial, deformation not modeled: J10-10 factor 1.4 - Pr/Pc", () => {
  const r = compute({ fy_ksi: 50, col_depth_dc_in: 14, col_web_tw_in: 0.5, col_area_ag_in2: 20, pr_kip: 500, pz_in_analysis: "no" });
  assert.ok(near(r.py_kip, 50 * 20), "Py = Fy x Ag = 1000 kip");
  assert.ok(near(r.axial_ratio, 500 / 1000), "Pr/Pc = 0.50");
  assert.equal(r.high_axial, true, "above the 0.40 threshold");
  assert.ok(near(r.reduction_factor, 1.4 - 0.5), "factor 0.90");
  assert.ok(near(r.rn_kip, 0.60 * 50 * 14 * 0.5 * 1 * 0.9), "0.60 Fy dc tw x 0.9 = 189 kip");
  assert.ok(near(r.phi_rn_kip, 0.90 * 189), "phi Rn = 170.1 kip");
});

test("below 0.40 Pc the factor is 1.0 and matches the no-axial shear case", () => {
  const r = compute({ fy_ksi: 50, col_depth_dc_in: 14, col_web_tw_in: 0.5, col_area_ag_in2: 20, pr_kip: 300, pz_in_analysis: "no" });
  assert.ok(near(r.axial_ratio, 0.3), "Pr/Pc = 0.30");
  assert.equal(r.high_axial, false, "below 0.40");
  assert.ok(near(r.reduction_factor, 1.0), "no reduction");
  assert.ok(near(r.phi_rn_kip, 0.90 * 0.60 * 50 * 14 * 0.5), "phi Rn = 189 kip, same as the shear tile");
});
