// Max boost for a charge-air temperature limit (turbo model, inverted): value-pin (calc-mechanic.js).
//
// computeTurboMaxBoostForChargeTemp solves the compressor-outlet model for boost:
//   PR = [1 + eff x (T_out/T_in - 1)]^(1/0.2857), temperatures absolute
//   max boost = ambient x (PR - 1)
// Only the generic sweeps drove it. The ^(1/0.2857) inversion and the ambient x (PR-1) are
// authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeTurboMaxBoostForChargeTemp, computeTurboPressureRatio } from "../../calc-mechanic.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const EXP = (1.4 - 1) / 1.4;

test("250F limit, 80F inlet, 70% eff, 14.7 psia -> 14.8 psi max boost (PR 2.01)", () => {
  const r = computeTurboMaxBoostForChargeTemp({ max_charge_temp_f: 250, inlet_temp_f: 80, compressor_eff_pct: 70, ambient_psia: 14.7 });
  const ratio = (250 + 459.67) / (80 + 459.67);
  const pr = Math.pow(1 + 0.70 * (ratio - 1), 1 / EXP);
  assert.ok(near(r.pressure_ratio, pr), "PR = [1 + eff(T_out/T_in - 1)]^(1/0.2857)");
  assert.ok(near(r.pressure_ratio, 2.008577641430064));
  assert.ok(near(r.max_boost_psi, 14.7 * (pr - 1)), "max boost = ambient (PR - 1)");
  assert.ok(near(r.max_boost_psi, 14.82609132902194));
});

test("It inverts the turbo-pressure-ratio tile: the boost that hits a given outlet temp", () => {
  // 15 psi boost gives ~251.6F outlet, so the max boost for a 251.58F limit is ~15 psi.
  const fwd = computeTurboPressureRatio({ boost_psi: 15, ambient_psia: 14.7, inlet_temp_f: 80, compressor_eff_pct: 70 });
  const back = computeTurboMaxBoostForChargeTemp({ max_charge_temp_f: fwd.t_out_f, inlet_temp_f: 80, compressor_eff_pct: 70, ambient_psia: 14.7 });
  assert.ok(near(back.max_boost_psi, 15, 1e-6), "round-trips to the 15 psi that produced that outlet temp");
});

test("A higher temperature limit allows more boost", () => {
  const cool = computeTurboMaxBoostForChargeTemp({ max_charge_temp_f: 200, inlet_temp_f: 80, compressor_eff_pct: 70 });
  const hot = computeTurboMaxBoostForChargeTemp({ max_charge_temp_f: 300, inlet_temp_f: 80, compressor_eff_pct: 70 });
  assert.ok(hot.max_boost_psi > cool.max_boost_psi, "a 300F ceiling permits more boost than 200F");
});

test("Guards: missing temps, limit at or below inlet, and efficiency out of range", () => {
  assert.ok(computeTurboMaxBoostForChargeTemp({ max_charge_temp_f: null, inlet_temp_f: 80 }).error, "blank limit refused");
  assert.ok(computeTurboMaxBoostForChargeTemp({ max_charge_temp_f: 80, inlet_temp_f: 80 }).error, "limit = inlet (no heat room) refused");
  assert.ok(computeTurboMaxBoostForChargeTemp({ max_charge_temp_f: 250, inlet_temp_f: 80, compressor_eff_pct: 0 }).error, "zero eff refused");
});
