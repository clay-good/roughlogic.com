// Walk-in cooler refrigeration load: value-pin (calc-refrigerant.js).
//
// computeWalkInCoolerLoad: transmission = U x A x dT; subtotal = transmission + infiltration + product +
//   internal; total = subtotal x safety factor; equipment load = total x 24 / run hours (the compressor runs
//   only part of the day). Only the generic sweeps drove it. The load buildup is authored here, not read.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeWalkInCoolerLoad as compute } from "../../calc-refrigerant.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("U .05, 2000 ft^2, 60 F, 5000+3000+1000 Btu/hr, 1.10 sf, 16 hr -> 6000 trans, 16500 total, 24750 equip", () => {
  const r = compute({ u_factor: 0.05, area_ft2: 2000, delta_t_f: 60, infiltration_btuh: 5000, product_btuh: 3000, internal_btuh: 1000, safety: 1.10, run_hours: 16 });
  assert.ok(near(r.transmission_btuh, 0.05 * 2000 * 60), "U A dT = 6000 Btu/hr");
  assert.ok(near(r.subtotal_btuh, 6000 + 5000 + 3000 + 1000), "sum of all gains = 15000");
  assert.ok(near(r.total_btuh, 15000 * 1.10), "x safety = 16500");
  assert.ok(near(r.equipment_btuh, 16500 * 24 / 16), "x 24/run = 24750 Btu/hr");
  assert.ok(near(r.tons, 16500 / 12000), "12000 Btu/hr per ton");
});

test("A shorter run time raises the equipment sizing (24/run)", () => {
  const long = compute({ u_factor: 0.05, area_ft2: 2000, delta_t_f: 60, infiltration_btuh: 5000, safety: 1.10, run_hours: 20 }).equipment_btuh;
  const short = compute({ u_factor: 0.05, area_ft2: 2000, delta_t_f: 60, infiltration_btuh: 5000, safety: 1.10, run_hours: 12 }).equipment_btuh;
  assert.ok(short > long, "fewer run hours -> larger equipment load");
});

test("Guards: non-positive U/area/dT, safety below 1, run over 24 hr", () => {
  assert.ok(compute({ u_factor: 0, area_ft2: 2000, delta_t_f: 60 }).error, "zero U refused");
  assert.ok(compute({ u_factor: 0.05, area_ft2: 2000, delta_t_f: 60, safety: 0.9 }).error, "safety < 1 refused");
  assert.ok(compute({ u_factor: 0.05, area_ft2: 2000, delta_t_f: 60, run_hours: 25 }).error, "run > 24 hr refused");
});
