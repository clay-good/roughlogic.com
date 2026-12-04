// Wobbe index (fuel-gas interchangeability): value-pin (calc-gas.js).
//
// computeWobbeIndex: WI = HHV / sqrt(specific gravity). Two gases of equal Wobbe deliver the same heat
//   through the same orifice at the same pressure. Authored from the Wobbe-index definition, not the
//   code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeWobbeIndex as compute } from "../../calc-gas.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("natural gas: 1000 BTU/ft^3, SG 0.60 gives WI ~1291", () => {
  const r = compute({ hhv_btu_ft3: 1000, specific_gravity: 0.60 });
  assert.ok(near(r.wobbe_index_btu_ft3, 1000 / Math.sqrt(0.60)), "1290.99");
});

test("propane: 2516 BTU/ft^3, SG 1.52 gives WI ~2041 (far from NG)", () => {
  const r = compute({ hhv_btu_ft3: 2516, specific_gravity: 1.52 });
  assert.ok(near(r.wobbe_index_btu_ft3, 2516 / Math.sqrt(1.52)), "2040.75");
  assert.ok(r.wobbe_index_btu_ft3 > 2000, "well above natural gas -> not interchangeable");
});
