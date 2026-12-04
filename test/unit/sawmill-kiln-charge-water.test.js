// Kiln charge water, oven-dry basis: value-pin (calc-sawmill.js).
//
// computeKilnChargeWater: wood moisture content is water weight over OVEN-DRY wood weight, so green = oven-dry x
//   (1 + MC/100). Oven-dry = green / (1 + MCi/100); water removed = oven-dry x (MCi - MCf)/100. The documented
//   trap is applying the oven-dry-basis percentage to the GREEN weight, which overstates the water by exactly
//   MCi%. Expected values authored from the mass balance, not read from the code. Only the generic sweeps drove
//   it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeKilnChargeWater as compute } from "../../calc-sawmill.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("10,000 lb green charge, 80% -> 8% MC, 2,000 BTU/lb", () => {
  const r = compute({ green_weight_lb: 10000, mc_initial_pct: 80, mc_final_pct: 8, btu_per_lb_water: 2000, schedule_days: 10, intermediate_mc_pct: 30 });
  assert.ok(near(r.oven_dry_lb, 10000 / 1.80), "green / (1 + MCi/100) = 5,555.6 lb");
  assert.ok(near(r.water_lb, (10000 / 1.80) * (80 - 8) / 100), "oven-dry x (MCi - MCf)/100 = 4,000 lb");
  assert.ok(near(r.wrong_way_lb, 10000 * (80 - 8) / 100), "the green-basis error gives 7,200 lb");
  assert.ok(near(r.wrong_way_excess_pct, 80), "overstated by exactly MCi = 80%");
  assert.ok(near(r.energy_btu, 4000 * 2000), "water mass x heat = 8,000,000 BTU");
});

test("vent load is the water over the schedule hours", () => {
  const r = compute({ green_weight_lb: 10000, mc_initial_pct: 80, mc_final_pct: 8, schedule_days: 10, intermediate_mc_pct: 30 });
  assert.ok(near(r.vent_lb_per_hr, 4000 / (10 * 24)), "4,000 lb over 240 h = 16.67 lb/hr");
});
