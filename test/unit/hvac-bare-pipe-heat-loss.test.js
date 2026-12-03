// Bare horizontal pipe heat loss (Churchill-Chu + radiation): value-pin (calc-hvac.js).
//
// computeBarePipeHeatLoss combines natural convection (Churchill-Chu) and radiation. The radiation
// coefficient has a clean closed form, authored here from Stefan-Boltzmann:
//   h_rad = eps x sigma x (Ts_R^4 - Ta_R^4) / (Ts_R - Ta_R), sigma = 0.1714e-8 BTU/hr-ft^2-R^4,
//   with absolute temperatures in Rankine (F + 459.67). The per-foot loss assembles as
//   q' = (pi x OD/12) x (h_conv + h_rad) x (Ts - Ta), and q_total = q' x length.
// Only the generic sweeps drove it. The radiation physics and the q assembly are authored here; the
// convection coefficient (too involved to re-derive) is pinned to its numeric anchor.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeBarePipeHeatLoss } from "../../calc-hvac.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("2.375 in OD, 250 F surface, 70 F air, eps 0.8, 10 ft still air", () => {
  const r = computeBarePipeHeatLoss({ od_in: 2.375, surface_f: 250, amb_f: 70, emissivity: 0.8, length_ft: 10 });
  const sigma = 0.1714e-8, TsR = 250 + 459.67, TaR = 70 + 459.67;
  const hRad = 0.8 * sigma * (Math.pow(TsR, 4) - Math.pow(TaR, 4)) / (TsR - TaR);
  assert.ok(near(r.rad_coefficient, hRad), "radiation coefficient from Stefan-Boltzmann");
  assert.ok(near(r.rad_coefficient, 1.3326252563518726));
  // Convection is the Churchill-Chu result; pin its numeric anchor.
  assert.ok(near(r.conv_coefficient, 1.2838401443204221), "natural-convection coefficient anchor");
  const areaPerFt = Math.PI * 2.375 / 12;
  const qPerFt = areaPerFt * (r.conv_coefficient + r.rad_coefficient) * (250 - 70);
  assert.ok(near(r.q_per_ft_btuh, qPerFt), "q' = pi(OD/12)(h_conv + h_rad)(Ts - Ta)");
  assert.ok(near(r.q_per_ft_btuh, 292.8328146400409));
  assert.ok(near(r.q_total_btuh, r.q_per_ft_btuh * 10), "total = per-foot x length");
  assert.ok(near(r.q_total_btuh, 2928.328146400409));
  assert.equal(r.gain, false, "a hot pipe loses heat");
  assert.equal(r.windy, false);
  assert.equal(r.forced_nusselt, 0, "no wind, no forced convection");
});

test("Radiation is roughly half the loss on an oxidized (eps 0.8) steel pipe", () => {
  const r = computeBarePipeHeatLoss({ od_in: 2.375, surface_f: 250, amb_f: 70, emissivity: 0.8, length_ft: 10 });
  assert.ok(r.conv_share > 0.45 && r.conv_share < 0.55, "convection and radiation are comparable");
  // Bright jacket (low emissivity) loses far less to radiation.
  const bright = computeBarePipeHeatLoss({ od_in: 2.375, surface_f: 250, amb_f: 70, emissivity: 0.1, length_ft: 10 });
  assert.ok(bright.rad_coefficient < r.rad_coefficient / 5, "eps 0.1 radiates about an eighth as much");
  assert.ok(bright.q_total_btuh < r.q_total_btuh, "so a bright pipe loses less");
});

test("A pipe colder than the air is flagged as a heat gain", () => {
  const r = computeBarePipeHeatLoss({ od_in: 2.375, surface_f: 45, amb_f: 70, emissivity: 0.8, length_ft: 10 });
  assert.equal(r.gain, true, "cold pipe, air warmer -> gain");
});

test("Guards: blank surface temp, non-positive OD, emissivity outside (0,1], negative wind", () => {
  assert.ok(computeBarePipeHeatLoss({ od_in: 2.375, surface_f: null, amb_f: 70 }).error, "blank surface temp refused");
  assert.ok(computeBarePipeHeatLoss({ od_in: 0, surface_f: 250, amb_f: 70 }).error, "zero OD refused");
  assert.ok(computeBarePipeHeatLoss({ od_in: 2.375, surface_f: 250, amb_f: 70, emissivity: 1.5 }).error, "emissivity over 1 refused");
  assert.ok(computeBarePipeHeatLoss({ od_in: 2.375, surface_f: 250, amb_f: 70, wind_mph: -5 }).error, "negative wind refused");
});
