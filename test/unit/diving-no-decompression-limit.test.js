// Repetitive-dive no-decompression bookkeeping: value-pin (calc-diving.js).
//
// computeNoDecompressionLimit: the adjusted NDL is the table's limit less the residual nitrogen time;
//   a nitrox mix's equivalent air depth = ((1 - FO2)/0.79) x (depth + 33) - 33 (floored at 0); the oxygen
//   check is ppO2 = FO2 x (1 + depth/33). Expected values authored from those standard relations (seawater
//   33 fsw/atm, air 79% N2), not read from the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeNoDecompressionLimit as compute } from "../../calc-diving.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("60 ft, table NDL 55 min, 21 min residual, EAN32", () => {
  const r = compute({ planned_depth_ft: 60, table_ndl_min: 55, residual_nitrogen_time_min: 21, planned_bottom_time_min: 30, alt_residual_time_min: 9, oxygen_fraction: 0.32, feet_per_atm: 33 });
  assert.ok(near(r.adjusted_ndl_min, 55 - 21), "34 min after crediting residual");
  assert.ok(near(r.credited_bottom_time_min, 21 + 30), "51 min credited");
  assert.ok(near(r.remaining_min, 34 - 30), "4 min unused");
  assert.equal(r.exceeds, false, "51 <= 55");
  assert.ok(near(r.residual_share_pct, 21 / 55 * 100), "residual is 38% of the limit");
  assert.ok(near(r.alt_adjusted_ndl_min, 55 - 9), "46 min after the longer surface interval");
  assert.ok(near(r.surface_interval_gain_min, 46 - 34), "12 min bought on the surface");
  assert.ok(near(r.equivalent_air_depth_ft, (0.68 / 0.79) * (60 + 33) - 33), "EAD ~ 47.05 ft");
  assert.ok(near(r.ppo2_at_depth, 0.32 * (1 + 60 / 33)), "ppO2 ~ 0.902 ata");
  assert.equal(r.oxygen_over, false);
});

test("a residual at or beyond the table's limit leaves no NDL (rejected)", () => {
  assert.ok(compute({ planned_depth_ft: 60, table_ndl_min: 55, residual_nitrogen_time_min: 55, planned_bottom_time_min: 10, oxygen_fraction: 0.32 }).error);
});
