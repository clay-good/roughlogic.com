// Metalworking-fluid concentration and top-up: value-pin (calc-machining.js).
//
// computeCuttingFluidConcentration: running concentration % = Brix x refractometer factor; to reach a
//   target, a lean sump needs concentrate = V (target - current) / (100 - target) and a rich sump needs
//   water = V (current - target) / target. Only the generic sweeps drove it. The refractometer relation
//   and the two dilution balances are authored here from the coolant method, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCuttingFluidConcentration as compute } from "../../calc-machining.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Brix 3 x factor 2 = 6%; a 50 gal sump to 8% needs ~1.087 gal concentrate", () => {
  const r = compute({ brix_reading: 3.0, refractometer_factor: 2.0, sump_volume_gal: 50, target_pct: 8 });
  assert.ok(near(r.current_pct, 6), "3 x 2");
  assert.equal(r.action, "add concentrate");
  assert.ok(near(r.add_gal, 50 * (8 - 6) / (100 - 8)), "V (target - current) / (100 - target)");
  assert.ok(near(r.add_gal, 1.086957, 1e-5), "~1.087 gal");
});

test("A rich sump adds water; a sump at target adds nothing", () => {
  const rich = compute({ brix_reading: 5.0, refractometer_factor: 2.0, sump_volume_gal: 50, target_pct: 8 });
  assert.ok(near(rich.current_pct, 10), "5 x 2");
  assert.equal(rich.action, "add water");
  assert.ok(near(rich.add_gal, 50 * (10 - 8) / 8), "V (current - target) / target = 12.5 gal");
  const at = compute({ brix_reading: 4.0, refractometer_factor: 2.0, sump_volume_gal: 50, target_pct: 8 });
  assert.equal(at.action, "none");
  assert.ok(near(at.add_gal, 0), "already at 8%");
});

test("Guards: impossible Brix x factor, non-positive factor/sump, target out of range", () => {
  assert.ok(compute({ brix_reading: 60, refractometer_factor: 2, sump_volume_gal: 50, target_pct: 8 }).error, "Brix x factor over 100% refused");
  assert.ok(compute({ brix_reading: 3, refractometer_factor: 0, sump_volume_gal: 50, target_pct: 8 }).error, "zero factor refused");
  assert.ok(compute({ brix_reading: 3, refractometer_factor: 2, sump_volume_gal: 0, target_pct: 8 }).error, "zero sump refused");
  assert.ok(compute({ brix_reading: 3, refractometer_factor: 2, sump_volume_gal: 50, target_pct: 100 }).error, "target 100% refused");
});
