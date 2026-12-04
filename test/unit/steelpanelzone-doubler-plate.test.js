// AISC doubler-plate sizing: value-pin (calc-steelpanelzone.js).
//
// computeSteelDoublerPlate: the bare panel-zone capacity is phi Rn = 0.90 x 0.60 Fy dc tw (Eq. J10-9); the
//   shortfall over the demand is carried by a doubler, t_strength = shortfall / (0.90 x 0.60 Fy dc). The seismic
//   stability minimum (AISC 341) is t >= (dz + wz) / 90 per plate. The plate is rounded up to the next 1/16 in.
//   Expected values authored from the published equations, not read from the code. Only the generic sweeps drove
//   it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSteelDoublerPlate as compute } from "../../calc-steelpanelzone.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("shortfall drives a doubler; stability governs its thickness", () => {
  const r = compute({ required_shear_kip: 250, fy_ksi: 50, col_depth_dc_in: 14, col_web_tw_in: 0.5, pz_depth_dz_in: 21, pz_width_wz_in: 10 });
  const perInch = 0.90 * 0.60 * 50 * 14;
  assert.ok(near(r.phi_rn_bare_kip, perInch * 0.5), "0.90 x 0.60 Fy dc tw = 189 kip");
  assert.ok(near(r.shortfall_kip, 250 - 189), "demand over bare = 61 kip");
  assert.ok(near(r.t_strength_in, 61 / perInch), "shortfall / perInch = 0.1614 in");
  assert.ok(near(r.t_stability_in, (21 + 10) / 90), "(dz + wz) / 90 = 0.3444 in");
  assert.equal(r.needs_doubler, true);
  assert.ok(near(r.t_required_in, (21 + 10) / 90), "stability governs over strength");
  assert.ok(near(r.t_plate_in, 0.375), "rounded up to the next 1/16 -> 6/16 in");
  assert.ok(/stability/.test(r.governed_by), "flagged as stability-governed");
});

test("a demand within the bare capacity needs no plate", () => {
  const r = compute({ required_shear_kip: 189, fy_ksi: 50, col_depth_dc_in: 14, col_web_tw_in: 0.5, pz_depth_dz_in: 21, pz_width_wz_in: 10 });
  assert.equal(r.needs_doubler, false, "250... bare capacity exactly, no shortfall");
  assert.ok(near(r.t_plate_in, 0), "no plate");
  assert.equal(r.governed_by, "none");
});
