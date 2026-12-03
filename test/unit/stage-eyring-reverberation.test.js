// Eyring-Norris reverberation time: value-pin (calc-stage.js).
//
// computeEyringReverberation: RT60 = k V / (-S ln(1 - a_bar)), k the imperial Sabine coefficient 0.049,
//   versus Sabine RT60 = k V / (S a_bar). Eyring returns a SHORTER RT60 than Sabine whenever a_bar is more
//   than a few tenths. Only the generic sweeps drove it. Both forms are authored here, not read from code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeEyringReverberation as compute } from "../../calc-stage.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("5000 ft^3, 1300 ft^2, a_bar 0.30 -> Eyring 0.53 s < Sabine 0.63 s, 390 sabins", () => {
  const r = compute({ volume_ft3: 5000, surface_area_ft2: 1300, avg_absorption: 0.30 });
  assert.ok(near(r.total_sabins, 1300 * 0.30), "A = S a_bar = 390 sabins");
  assert.ok(near(r.rt60_eyring_s, 0.049 * 5000 / (-1300 * Math.log(1 - 0.30))), "Eyring -S ln(1-a)");
  assert.ok(near(r.rt60_sabine_s, 0.049 * 5000 / (1300 * 0.30)), "Sabine S a_bar");
  assert.ok(near(r.rt60_eyring_s, 0.5284, 1e-4), "~0.53 s Eyring");
  assert.ok(near(r.rt60_sabine_s, 0.6282, 1e-4), "~0.63 s Sabine");
  assert.ok(r.rt60_eyring_s < r.rt60_sabine_s, "Eyring shorter at high absorption");
});

test("At low absorption the two forms converge (-ln(1-a) -> a)", () => {
  const r = compute({ volume_ft3: 5000, surface_area_ft2: 1300, avg_absorption: 0.02 });
  assert.ok(Math.abs(r.rt60_eyring_s - r.rt60_sabine_s) < 0.05 * r.rt60_sabine_s, "within 5% at a_bar 0.02");
});

test("Guards: a_bar out of (0,1), non-positive volume/area/coefficient", () => {
  assert.ok(compute({ volume_ft3: 5000, surface_area_ft2: 1300, avg_absorption: 1 }).error, "a_bar=1 (anechoic) refused");
  assert.ok(compute({ volume_ft3: 5000, surface_area_ft2: 1300, avg_absorption: 0 }).error, "a_bar=0 refused");
  assert.ok(compute({ volume_ft3: 0, surface_area_ft2: 1300, avg_absorption: 0.3 }).error, "zero volume refused");
  assert.ok(compute({ volume_ft3: 5000, surface_area_ft2: 0, avg_absorption: 0.3 }).error, "zero area refused");
});
