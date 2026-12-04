// Sweat rate and rehydration: value-pin (calc-rescue.js).
//
// computeSweatRateHydration: weight change (oz) = (pre - post) lb x 16; sweat loss = weight
//   change + fluid consumed - urine; rate = sweat loss / hours; %BW loss = (pre - post)/pre;
//   rehydration target = 1.5 x the weight-change deficit. Authored from the sweat-balance
//   method (ACSM), not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSweatRateHydration as compute } from "../../calc-rescue.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("pre 180 lb, post 178 lb, 32 oz fluid, 8 oz urine, 2 hr", () => {
  const r = compute({ pre_weight_lb: 180, post_weight_lb: 178, fluid_oz: 32, urine_oz: 8, duration_hr: 2 });
  assert.ok(near(r.sweat_loss_oz, (180 - 178) * 16 + 32 - 8), "deficit x16 + fluid - urine = 56 oz");
  assert.ok(near(r.sweat_rate_oz_hr, 56 / 2), "56/2 = 28 oz/hr");
  assert.ok(near(r.pct_bw_loss, (180 - 178) / 180 * 100), "~1.11% body weight");
  assert.ok(near(r.rehydration_oz, 1.5 * (180 - 178) * 16), "1.5 x 32 = 48 oz");
  assert.equal(r.over_2pct, false, "1.11% is under the 2% threshold");
});

test("a 2.78% loss trips the 2% performance flag", () => {
  const r = compute({ pre_weight_lb: 180, post_weight_lb: 175, fluid_oz: 0, urine_oz: 0, duration_hr: 2 });
  assert.ok(near(r.pct_bw_loss, (180 - 175) / 180 * 100), "~2.78%");
  assert.equal(r.over_2pct, true);
});
