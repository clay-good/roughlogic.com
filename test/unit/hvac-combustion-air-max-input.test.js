// Confined-space threshold for combustion air (standard volume method, NFPA 54 / IFGC): value-pin (calc-hvac.js).
//
// computeCombustionAirMaxInput: the standard (volume) method treats a space as UN-confined up to
//   50 ft^3 per 1,000 BTU/hr of appliance input, so max_btu_input = (room_volume / 50) x 1,000.
// Only the generic sweeps drove it. The 50 ft^3/1,000 BTU/hr rule is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCombustionAirMaxInput } from "../../calc-hvac.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("2,000 ft^3 room -> 40,000 BTU/hr before the space is 'confined'", () => {
  const r = computeCombustionAirMaxInput({ room_volume_ft3: 2000 });
  assert.ok(near(r.max_btu_input, (2000 / 50) * 1000), "max input = (V / 50 ft^3-per-1000BTU) x 1000");
  assert.equal(r.max_btu_input, 40000);
  assert.ok(near(r.max_kbtu_input, 40), "kBTU = BTU / 1000");
});

test("The threshold is linear in room volume: 50 ft^3 buys exactly 1,000 BTU/hr", () => {
  const small = computeCombustionAirMaxInput({ room_volume_ft3: 50 });
  assert.equal(small.max_btu_input, 1000, "50 ft^3 -> 1,000 BTU/hr");
  const big = computeCombustionAirMaxInput({ room_volume_ft3: 4000 });
  assert.equal(big.max_btu_input, 80000, "twice the volume, twice the allowable input");
});

test("Guard: a non-positive room volume is refused", () => {
  assert.ok(computeCombustionAirMaxInput({ room_volume_ft3: 0 }).error, "zero volume refused");
  assert.ok(computeCombustionAirMaxInput({ room_volume_ft3: -100 }).error, "negative volume refused");
});
