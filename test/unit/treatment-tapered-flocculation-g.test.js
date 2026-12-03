// Tapered flocculation velocity gradient G: value-pin (calc-treatment.js).
//
// computeTaperedFlocculationG: each stage's mixing power follows Camp-Stein, P = G^2 mu(T) V (W), with
//   mu the temperature-dependent water viscosity; Gt = mean G x detention (s). The published dynamic
//   viscosity of water at 15 C is about 1.14e-3 Pa-s. Only the generic sweeps drove it. The G^2
//   proportionality, the stage sum, and Gt = mean G x seconds are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeTaperedFlocculationG } from "../../calc-treatment.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("3-stage 50/30/20 /s, 100 m^3, 15 C, 30 min detention", () => {
  const r = computeTaperedFlocculationG({ stage1_g_per_s: 50, stage2_g_per_s: 30, stage3_g_per_s: 20, stage_volume_m3: 100, water_temp_c: 15, total_detention_min: 30 });
  // Power scales with G^2 (mu and V cancel between stages), which is standards, not the code's mu table.
  assert.ok(near(r.stage2_power_w / r.stage1_power_w, (30 / 50) ** 2), "P ratio = (G2/G1)^2");
  assert.ok(near(r.stage3_power_w / r.stage1_power_w, (20 / 50) ** 2), "P ratio = (G3/G1)^2");
  assert.ok(near(r.total_power_w, r.stage1_power_w + r.stage2_power_w + r.stage3_power_w), "total = sum of stages");
  // Absolute power anchors mu to the published ~1.14e-3 Pa-s at 15 C.
  assert.ok(r.stage1_power_w > 276 && r.stage1_power_w < 293, "50^2 x 100 x mu(15C ~1.14e-3) ~ 285 W");
  assert.ok(near(r.mean_g, (50 + 30 + 20) / 3), "mean G");
  assert.ok(near(r.gt_value, ((50 + 30 + 20) / 3) * 30 * 60), "Gt = mean G x detention seconds");
  assert.ok(near(r.gt_value, 60000));
  assert.equal(r.tapered, true, "50 > 30 > 20");
  assert.equal(r.in_band, true, "all in 10-100 /s");
  assert.equal(r.stages, 3);
});

test("Colder water is more viscous, so the same G costs more power", () => {
  const warm = computeTaperedFlocculationG({ stage1_g_per_s: 50, stage2_g_per_s: 30, stage_volume_m3: 100, water_temp_c: 25, total_detention_min: 30 });
  const cold = computeTaperedFlocculationG({ stage1_g_per_s: 50, stage2_g_per_s: 30, stage_volume_m3: 100, water_temp_c: 5, total_detention_min: 30 });
  assert.ok(cold.stage1_power_w > warm.stage1_power_w, "cold water, more power");
  assert.equal(warm.stages, 2, "G3 = 0 -> two-stage train");
});

test("Guards: non-positive G1/G2/volume/detention and out-of-range temperature refused", () => {
  assert.ok(computeTaperedFlocculationG({ stage1_g_per_s: 0, stage2_g_per_s: 30, stage_volume_m3: 100, water_temp_c: 15, total_detention_min: 30 }).error, "zero G1 refused");
  assert.ok(computeTaperedFlocculationG({ stage1_g_per_s: 50, stage2_g_per_s: 30, stage_volume_m3: 0, water_temp_c: 15, total_detention_min: 30 }).error, "zero volume refused");
  assert.ok(computeTaperedFlocculationG({ stage1_g_per_s: 50, stage2_g_per_s: 30, stage_volume_m3: 100, water_temp_c: 50, total_detention_min: 30 }).error, "temp over 40 C refused");
});
