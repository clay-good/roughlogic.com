// Dehumidifier field derate vs AHAM nameplate (IICRC S500): value-pin (calc-restoration.js).
//
// computeDehumidifierDerate: effective = aham x derate; units_by_nameplate = ceil(demand/aham);
//   units_by_field = ceil(demand/effective); shortfall = field - nameplate.
// Only the generic sweeps drove it. The derate multiplier and the two ceiling counts are authored
// here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeDehumidifierDerate } from "../../calc-restoration.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("130 ppd AHAM, 0.5 field derate, 300 ppd demand -> 65 effective, 3 vs 5 units, 2 short", () => {
  const r = computeDehumidifierDerate({ aham_pints_per_day: 130, derate_factor: 0.5, required_pints_per_day: 300 });
  assert.equal(r.effective_pints, 130 * 0.5, "effective = AHAM x derate");
  assert.equal(r.effective_pints, 65);
  assert.equal(r.units_by_nameplate, Math.ceil(300 / 130), "nameplate count = ceil(demand / AHAM)");
  assert.equal(r.units_by_nameplate, 3);
  assert.equal(r.units_by_field, Math.ceil(300 / 65), "field count = ceil(demand / effective)");
  assert.equal(r.units_by_field, 5);
  assert.equal(r.shortfall_units, 5 - 3, "derating adds 2 units over the nameplate estimate");
});

test("A harsher derate lowers the effective capacity proportionally", () => {
  const mild = computeDehumidifierDerate({ aham_pints_per_day: 130, derate_factor: 0.8, required_pints_per_day: 300 });
  const harsh = computeDehumidifierDerate({ aham_pints_per_day: 130, derate_factor: 0.4, required_pints_per_day: 300 });
  assert.ok(near(harsh.effective_pints, mild.effective_pints / 2), "half the derate, half the effective capacity");
});

test("Guards: non-positive AHAM/demand, and a derate outside (0,1]", () => {
  assert.ok(computeDehumidifierDerate({ aham_pints_per_day: 0, derate_factor: 0.5, required_pints_per_day: 300 }).error, "zero AHAM refused");
  assert.ok(computeDehumidifierDerate({ aham_pints_per_day: 130, derate_factor: 0.5, required_pints_per_day: 0 }).error, "zero demand refused");
  assert.ok(computeDehumidifierDerate({ aham_pints_per_day: 130, derate_factor: 1.5, required_pints_per_day: 300 }).error, "derate over 1 refused");
});
