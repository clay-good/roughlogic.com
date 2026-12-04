// Flat-surface heat loss to still air: value-pin (calc-hvacsystems.js).
//
// computeFlatSurfaceHeatLoss: area = a*b, vertical characteristic length = height (side a), radiation
//   coefficient = emissivity * sigma * (TsR^4 - TaR^4)/(TsR - TaR), flux = (h_conv + h_rad)(Ts - Ta), Q =
//   flux * area. Only the generic sweeps drove it. The standard-independent pieces (geometry, Stefan-
//   Boltzmann radiation, assembly) are authored from the physics, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeFlatSurfaceHeatLoss as compute } from "../../calc-hvacsystems.js";

const near = (a, b, tol = 1e-7) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("2x3 ft vertical plate, 200 F in 70 F air, emissivity 0.9: geometry, radiation, assembly", () => {
  const r = compute({ orientation: "vertical", side_a_ft: 2, side_b_ft: 3, surface_f: 200, amb_f: 70, emissivity: 0.9 });
  const TsR = 200 + 459.67, TaR = 70 + 459.67;
  const radc = 0.9 * 0.1714e-8 * (TsR ** 4 - TaR ** 4) / (TsR - TaR);
  assert.ok(near(r.area_ft2, 6), "area = a x b");
  assert.ok(near(r.characteristic_length_ft, 2), "vertical plate scales on its height");
  assert.ok(near(r.rad_coefficient, radc), "Stefan-Boltzmann linearized radiation coefficient");
  assert.ok(near(r.flux_btu_hr_ft2, (r.conv_coefficient + r.rad_coefficient) * (200 - 70)), "flux = (h_conv + h_rad) dT");
  assert.ok(near(r.q_total_btuh, r.flux_btu_hr_ft2 * 6), "Q = flux x area");
  assert.equal(r.gain, false, "hot surface loses heat");
});

test("A surface colder than the air is a heat gain", () => {
  const r = compute({ orientation: "vertical", side_a_ft: 2, side_b_ft: 3, surface_f: 40, amb_f: 70, emissivity: 0.9 });
  assert.equal(r.gain, true, "cold plate gains heat");
});

test("Guards: blank surface temp, non-positive dimension, emissivity out of range", () => {
  assert.ok(compute({ side_a_ft: 2, side_b_ft: 3, amb_f: 70 }).error, "blank surface temp");
  assert.ok(compute({ surface_f: 200, side_a_ft: 0, side_b_ft: 3, amb_f: 70 }).error, "zero dimension");
  assert.ok(compute({ surface_f: 200, side_a_ft: 2, side_b_ft: 3, amb_f: 70, emissivity: 1.5 }).error, "emissivity > 1");
});
