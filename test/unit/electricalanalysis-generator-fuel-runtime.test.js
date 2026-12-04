// Standby generator fuel runtime: value-pin (calc-electricalanalysis.js).
//
// computeGeneratorFuelRuntime: usable fuel = tank * usable%; runtime = usable / consumption; for a target
//   duration, fuel = consumption * hours and tank = fuel / usable%. Only the generic sweeps drove it.
//   Values authored from the runtime relation, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeGeneratorFuelRuntime as compute } from "../../calc-electricalanalysis.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("100 gal tank, 3.0 gph, 90% usable, 72 h target", () => {
  const r = compute({ tank_capacity_gal: 100, consumption_gph: 3.0, usable_pct: 90, target_runtime_hr: 72 });
  assert.ok(near(r.usable_gallons, 100 * 90 / 100), "90 usable gallons");
  assert.ok(near(r.runtime_hr, 90 / 3.0), "30 h on a full tank");
  assert.ok(near(r.runtime_days, 30 / 24), "1.25 days");
  assert.ok(near(r.fuel_for_target_gal, 3.0 * 72), "216 gal for 72 h");
  assert.ok(near(r.tank_for_target_gal, 3.0 * 72 / 0.90), "240 gal tank for 72 h");
  assert.equal(r.meets_target, false, "30 h < 72 h");
});

test("Guards: non-positive tank, consumption", () => {
  assert.ok(compute({ tank_capacity_gal: 0, consumption_gph: 3 }).error, "zero tank");
  assert.ok(compute({ tank_capacity_gal: 100, consumption_gph: 0 }).error, "zero consumption");
});
