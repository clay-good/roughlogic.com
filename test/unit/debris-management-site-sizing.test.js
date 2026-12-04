// Debris management site sizing: value-pin (calc-debris.js).
//
// computeDebrisSiteSizing: FEMA-325 Appendix B. Storage per acre = 4,840 sq yd x stack height / 3 (a 10 ft
//   stack = 16,133 cy/acre); gross site = storage acres / land-use fraction (0.6 -> factor 1.667); Chapter 8
//   cross-check ~100 acres per 1,000,000 cy; grinding leaves 25%, burning 5%; processing days = cy / rate /
//   (machines x hours). Expected values authored from the published model, not read from the code. Only the
//   generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeDebrisSiteSizing as compute } from "../../calc-debris.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("7,000,000 cy total, 2,100,000 cy woody, 10 ft stacks, grinding, 4 machines", () => {
  const r = compute({ debris_volume_cy: 7000000, woody_volume_cy: 2100000, stack_height_ft: 10, land_use_fraction: 0.6, site_fill_count: 1, reduction_method: "grind", processing_rate_cyh: 125, machine_count: 4, operating_hours_per_day: 10 });
  assert.ok(near(r.storage_cy_per_acre, 4840 * 10 / 3), "16,133 cy/acre at 10 ft");
  assert.ok(near(r.storage_acres, 7000000 / (4840 * 10 / 3)), "~ 433.9 acres of piles");
  assert.ok(near(r.land_use_factor, 1 / 0.6), "1.667");
  assert.ok(near(r.gross_site_acres, (7000000 / (4840 * 10 / 3)) / 0.6), "~ 723.1 acres gross");
  assert.ok(near(r.ch8_check_acres, 7000000 * 100 / 1000000), "700 acres Chapter 8 cross-check");
  assert.ok(near(r.ground_volume_cy, 2100000 * 0.25), "grinding leaves 25% = 525,000 cy");
  assert.ok(near(r.burned_volume_cy, 2100000 * 0.05), "burning leaves 5% = 105,000 cy");
  assert.ok(near(r.processing_machine_hours, 2100000 / 125), "16,800 machine-hours");
  assert.ok(near(r.processing_days, 2100000 / 125 / (4 * 10)), "420 days");
});

test("burning leaves a twentieth where grinding leaves a quarter", () => {
  const r = compute({ debris_volume_cy: 1000, woody_volume_cy: 1000, reduction_method: "burn", machine_count: 1 });
  assert.ok(near(r.reduced_volume_cy, 1000 * 0.05), "50 cy of ash");
  assert.ok(near(r.volume_removed_cy, 1000 - 50), "950 cy removed");
});
