// Net radiant heat exchange: value-pin (calc-cross.js).
//
// computeRadiantHeatExchange: Stefan-Boltzmann q = eps F sigma A (T_s^4 - T_surr^4), sigma =
//   0.1714e-8 BTU/(hr ft^2 R^4), temperatures in absolute Rankine (F + 459.67); watts = BTU/hr /
//   3.412142. Only the generic sweeps drove it. Values authored from the radiation law, not the
//   code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeRadiantHeatExchange as compute } from "../../calc-cross.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

const SIGMA = 0.1714e-8;

test("10 ft^2 at eps 0.9, 200 F surface into 70 F surroundings, F = 1", () => {
  const r = compute({ area_ft2: 10, emissivity: 0.9, surface_temp_f: 200, surroundings_temp_f: 70, view_factor: 1 });
  const tsR = 200 + 459.67, tsurrR = 70 + 459.67;
  const q = 0.9 * 1 * SIGMA * 10 * (tsR ** 4 - tsurrR ** 4);
  assert.ok(near(r.heat_rate_btu_hr, q), "1707 BTU/hr");
  assert.ok(near(r.heat_rate_w, q / 3.412142), "500 W");
  assert.ok(near(r.surface_temp_r, tsR), "659.67 R");
  assert.equal(r.direction, "net loss from the surface");
});

test("Exchange is linear in emissivity, area, and view factor", () => {
  const a = compute({ area_ft2: 10, emissivity: 0.9, surface_temp_f: 200, surroundings_temp_f: 70, view_factor: 1 });
  const b = compute({ area_ft2: 20, emissivity: 0.45, surface_temp_f: 200, surroundings_temp_f: 70, view_factor: 1 });
  assert.ok(near(b.heat_rate_btu_hr, a.heat_rate_btu_hr), "double area, half emissivity -> same q");
});

test("Guards: emissivity over 1, blank temperature", () => {
  assert.ok(compute({ area_ft2: 10, emissivity: 1.2, surface_temp_f: 200, surroundings_temp_f: 70 }).error, "emissivity <= 1");
  assert.ok(compute({ area_ft2: 10, emissivity: 0.9, surface_temp_f: "", surroundings_temp_f: 70 }).error, "temperature required");
});
