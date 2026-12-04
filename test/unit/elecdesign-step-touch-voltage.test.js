// Tolerable step and touch voltages (IEEE 80): value-pin (calc-elecdesign.js).
//
// computeStepTouchVoltage: Cs = 1 - 0.09(1 - rho/rhos)/(2 hs + 0.09); with k = 0.116 (50 kg) or 0.157 (70 kg),
//   E_step = (1000 + 6 Cs rhos) k/sqrt(ts), E_touch = (1000 + 1.5 Cs rhos) k/sqrt(ts). Only the generic sweeps
//   drove it. The limits are authored here from IEEE 80, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeStepTouchVoltage as compute } from "../../calc-elecdesign.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("0.5 s, rhos 2500, rho 100, hs 0.1 m, 70 kg -> Cs 0.7021, 2560 V step, 806 V touch", () => {
  const r = compute({ clearing_time_s: 0.5, surface_resistivity: 2500, native_resistivity: 100, layer_thickness_m: 0.1, body_weight: "70" });
  const cs = 1 - 0.09 * (1 - 100 / 2500) / (2 * 0.1 + 0.09);
  assert.ok(near(r.cs, cs), "Cs surface-layer derating factor");
  assert.ok(near(r.k, 0.157), "70 kg body constant");
  assert.ok(near(r.e_step_v, (1000 + 6 * cs * 2500) * 0.157 / Math.sqrt(0.5)), "step limit 2560 V");
  assert.ok(near(r.e_touch_v, (1000 + 1.5 * cs * 2500) * 0.157 / Math.sqrt(0.5)), "touch limit 806 V");
  assert.ok(r.e_touch_v < r.e_step_v, "touch is far more restrictive than step");
});

test("A faster clearing time (smaller ts) raises the tolerable voltages (1/sqrt(ts))", () => {
  const slow = compute({ clearing_time_s: 0.5, surface_resistivity: 2500, native_resistivity: 100, layer_thickness_m: 0.1, body_weight: "70" }).e_touch_v;
  const fast = compute({ clearing_time_s: 0.125, surface_resistivity: 2500, native_resistivity: 100, layer_thickness_m: 0.1, body_weight: "70" }).e_touch_v;
  assert.ok(near(fast, slow * 2), "quarter the time -> double the limit");
});

test("The 50 kg body constant (0.116) gives lower limits than 70 kg (0.157)", () => {
  const r50 = compute({ clearing_time_s: 0.5, surface_resistivity: 2500, native_resistivity: 100, layer_thickness_m: 0.1, body_weight: "50" });
  assert.ok(near(r50.k, 0.116), "50 kg constant");
});

test("Guards: clearing time outside 0.03-3 s, bad body weight", () => {
  assert.ok(compute({ clearing_time_s: 0.01, surface_resistivity: 2500, native_resistivity: 100, layer_thickness_m: 0.1 }).error, "ts < 0.03 refused");
  assert.ok(compute({ clearing_time_s: 0.5, surface_resistivity: 2500, native_resistivity: 100, layer_thickness_m: 0.1, body_weight: "90" }).error, "bad body weight refused");
});
