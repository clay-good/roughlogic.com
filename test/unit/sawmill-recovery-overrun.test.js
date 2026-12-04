// Lumber recovery and overrun: value-pin (calc-sawmill.js).
//
// computeLumberRecoveryOverrun: overrun = (tallied - scaled)/scaled x 100. Lumber recovery factor = actual bf /
//   log cubic volume. The scale-rule bias overrun compares Doyle (fixed 4 in slab allowance, bf = (D-4)^2 x
//   L/16) against International 1/4. A thinner kerf raises the lumber by (k + t)/(k' + t) - 1. Expected values
//   authored from the published scale rules, not read from the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeLumberRecoveryOverrun as compute } from "../../calc-sawmill.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("1,200 tallied vs 1,000 scaled bf; 16 in x 16 ft log", () => {
  const r = compute({ scaled_bf: 1000, actual_bf: 1200, log_volume_cuft: 180, benchmark_lrf: 7, avg_log_diameter_in: 16, log_length_ft: 16, kerf_in: 0.25, target_kerf_in: 0.125, board_thickness_in: 1 });
  assert.ok(near(r.overrun_pct, (1200 - 1000) / 1000 * 100), "20% overrun");
  assert.ok(near(r.recovery_bf_per_cuft, 1200 / 180), "6.667 bf/ft^3");
  assert.ok(near(r.lrf_vs_benchmark_pct, (1200 / 180 / 7 - 1) * 100), "-4.76% vs the 7 benchmark");
  assert.ok(near(r.doyle_bf, Math.pow(16 - 4, 2) * (16 / 16)), "Doyle (D-4)^2 x L/16 = 144 bf");
  assert.ok(near(r.kerf_gain_pct, (1.25 / 1.125 - 1) * 100), "11.11% from the thinner kerf");
  assert.ok(near(r.sawdust_share_pct, 0.25 / 1.25 * 100), "kerf share 20%");
});

test("Doyle's 4 in slab allowance is the floor on scalable diameter", () => {
  const r = compute({ scaled_bf: 1000, actual_bf: 1200, log_volume_cuft: 180, benchmark_lrf: 7, avg_log_diameter_in: 4.5, log_length_ft: 16, kerf_in: 0.25, target_kerf_in: 0.125, board_thickness_in: 1 });
  assert.ok(near(r.doyle_bf, Math.pow(4.5 - 4, 2) * 1), "tiny Doyle volume on a 4.5 in log = 0.25 bf");
  assert.ok(r.scale_bias_overrun_pct > r.overrun_pct, "Doyle's bias alone exceeds the tally on small logs");
});
