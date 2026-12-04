// Bifacial PV rear-side gain: value-pin (calc-solarfield.js).
//
// computeBifacialPvGain: gain = bifaciality x (rear irradiance / front irradiance); effective power =
//   front power x (1 + gain). Authored from the bifacial-gain definition, not the code. Only the generic
//   sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeBifacialPvGain as compute } from "../../calc-solarfield.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("phi 0.75, 150/1000 W/m^2 rear/front gives 11.25% gain", () => {
  const r = compute({ front_poa_wm2: 1000, rear_poa_wm2: 150, bifaciality: 0.75, front_power_w: 400 });
  assert.ok(near(r.bifacial_gain_pct, 11.25), "0.75 * (150/1000) * 100");
  assert.ok(near(r.effective_power_w, 445), "400 * 1.1125");
});

test("a brighter rear (white roof) lifts the gain proportionally", () => {
  const r = compute({ front_poa_wm2: 1000, rear_poa_wm2: 250, bifaciality: 0.75, front_power_w: 400 });
  assert.ok(near(r.bifacial_gain_pct, 18.75), "0.75 * 0.25 * 100");
  assert.ok(near(r.effective_power_w, 475), "400 * 1.1875");
});
