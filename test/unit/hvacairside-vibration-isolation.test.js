// Vibration isolation efficiency: value-pin (calc-hvacairside.js).
//
// computeVibrationIsolation: fn = 3.13/sqrt(deflection) Hz, disturbing = rpm/60, ratio =
//   disturbing/fn, transmissibility = 1/|ratio^2 - 1|, efficiency = (1 - T) x 100 when ratio > sqrt(2).
//   Authored from the Den Hartog single-DOF relation, not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeVibrationIsolation as compute } from "../../calc-hvacairside.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("1 in static deflection at 1200 rpm", () => {
  const r = compute({ equipment_rpm: 1200, static_deflection_in: 1 });
  assert.ok(near(r.fn_hz, 3.13), "3.13/sqrt(1)");
  assert.ok(near(r.fn_cpm, 3.13 * 60), "187.8 cpm");
  assert.ok(near(r.disturbing_hz, 20), "1200/60");
  assert.ok(near(r.ratio, 20 / 3.13), "6.390");
  const T = 1 / Math.abs(Math.pow(20 / 3.13, 2) - 1);
  assert.ok(near(r.transmissibility, T), "0.0251");
  assert.ok(near(r.efficiency_pct, (1 - T) * 100), "97.49%");
  assert.equal(r.isolating, true);
});

test("Below the sqrt(2) ratio the mount amplifies (no efficiency)", () => {
  const r = compute({ equipment_rpm: 1200, static_deflection_in: 0.02 });
  assert.equal(r.isolating, false, "ratio < sqrt(2)");
  assert.equal(r.efficiency_pct, null);
});

test("Guards: nonpositive rpm, nonpositive deflection", () => {
  assert.ok(compute({ equipment_rpm: 0, static_deflection_in: 1 }).error, "rpm > 0");
  assert.ok(compute({ equipment_rpm: 1200, static_deflection_in: 0 }).error, "deflection > 0");
});
