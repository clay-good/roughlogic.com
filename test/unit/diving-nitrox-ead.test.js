// Nitrox equivalent air depth: value-pin (calc-diving.js).
//
// computeNitroxEad: EAD = ((1 - FO2)/0.79) x (depth + 33) - 33 (holds the nitrogen partial pressure equal
//   to an air dive at the EAD); the oxygen check ppO2 = FO2 x (1 + depth/33) runs on the same inputs; the
//   mix for a target EAD and the deepest usable mix (floored) come from the same relations. Expected values
//   authored from those, not read from the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeNitroxEad as compute } from "../../calc-diving.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("EAN36 at 100 ft, target EAD 80 ft, 1.4 limit -- EAD passes but oxygen fails", () => {
  const r = compute({ oxygen_fraction: 0.36, depth_ft: 100, target_ead_ft: 80, ppo2_limit: 1.4, feet_per_atm: 33 });
  const ata = 1 + 100 / 33;
  assert.ok(near(r.equivalent_air_depth_ft, (0.64 / 0.79) * (100 + 33) - 33), "EAD ~ 74.75 ft");
  assert.ok(near(r.depth_reduction_ft, 100 - ((0.64 / 0.79) * (100 + 33) - 33)), "~ 25.3 ft shallower");
  assert.ok(near(r.pn2_at_depth, 0.64 * ata), "pN2 ~ 2.579 ata");
  assert.ok(near(r.mix_for_target_ead, 1 - 0.79 * (80 + 33) / (100 + 33)), "~ 0.3288 O2 for an 80 ft EAD");
  assert.ok(near(r.ppo2_at_depth, 0.36 * ata), "~ 1.451 ata");
  assert.equal(r.oxygen_ok, false, "1.451 > 1.4: the mix is not usable at 100 ft");
  assert.equal(r.deepest_usable_pct_floor, 34, "EAN34 is the richest floored mix the depth allows");
  assert.ok(near(r.deepest_usable_ppo2, 0.34 * ata), "EAN34 ~ 1.370 ata, under the limit");
  assert.ok(near(r.deepest_usable_ead_ft, (0.66 / 0.79) * (100 + 33) - 33), "its EAD ~ 78.11 ft");
});

test("a target EAD not shallower than the actual depth is rejected", () => {
  assert.ok(compute({ oxygen_fraction: 0.36, depth_ft: 100, target_ead_ft: 100, ppo2_limit: 1.4 }).error);
});
