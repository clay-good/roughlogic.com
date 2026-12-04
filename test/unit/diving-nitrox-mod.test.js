// Nitrox maximum operating depth and best mix: value-pin (calc-diving.js).
//
// computeNitroxMod: ppO2 = FO2 x (1 + depth/33); MOD = 33 x (ppO2_limit/FO2 - 1); best mix for a depth =
//   ppO2_limit / absolute pressure, FLOORED to a blendable whole percent (rounding a blend up puts the
//   diver past the limit). Expected values authored from those relations, not read from the code. Only the
//   generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeNitroxMod as compute } from "../../calc-diving.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("EAN32 at 80 ft, 1.4 working / 1.6 contingency limits", () => {
  const r = compute({ oxygen_fraction: 0.32, ppo2_limit: 1.4, contingency_ppo2_limit: 1.6, planned_depth_ft: 80, feet_per_atm: 33 });
  const ata = 1 + 80 / 33;
  assert.ok(near(r.ppo2_at_depth, 0.32 * ata), "~ 1.096 ata");
  assert.ok(near(r.mod_working_ft, 33 * (1.4 / 0.32 - 1)), "111.375 ft working MOD");
  assert.ok(near(r.mod_contingency_ft, 33 * (1.6 / 0.32 - 1)), "132 ft contingency MOD");
  assert.ok(near(r.air_mod_ft, 33 * (1.4 / 0.21 - 1)), "187 ft where air reaches the limit");
  assert.ok(near(r.best_mix_fraction, Math.min(1, 1.4 / ata)), "exact best mix ~ 0.4088");
  assert.equal(r.best_mix_pct_floor, 40, "floored to EAN40, not rounded up");
  assert.ok(near(r.best_mix_ppo2, 0.40 * ata), "EAN40 delivers ~ 1.370 ata, under the limit");
  assert.equal(r.within_working, true);
});

test("the floor keeps the blend at or under the limit (EAN41 here would exceed it)", () => {
  const r = compute({ oxygen_fraction: 0.32, ppo2_limit: 1.4, planned_depth_ft: 80, feet_per_atm: 33 });
  const ata = 1 + 80 / 33;
  assert.ok((r.best_mix_pct_floor + 1) / 100 * ata > 1.4, "EAN41 would be past 1.4 ata");
});
