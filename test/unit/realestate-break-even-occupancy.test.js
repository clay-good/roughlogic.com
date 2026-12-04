// Break-even occupancy = (opex + debt service) / PGI: value-pin (calc-realestate.js).
//
// computeBreakEvenOccupancy: BEO% = (opex + debt)/PGI x100; cushion = target - BEO. Only the generic
//   sweeps drove it. Values authored from the definition, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeBreakEvenOccupancy as compute } from "../../calc-realestate.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("60k opex + 90k debt on 200k PGI, 92% target", () => {
  const r = compute({ opex: 60000, debt_svc: 90000, pgi: 200000, target_occ: 92 });
  assert.ok(near(r.beo_pct, (60000 + 90000) / 200000 * 100), "75% break-even");
  assert.ok(near(r.cushion_pts, 92 - 75), "17-point cushion to market");
});

test("Guards: fraction target, non-positive PGI", () => {
  assert.ok(compute({ opex: 60000, debt_svc: 90000, pgi: 200000, target_occ: 0.92 }).error, "percent not fraction");
  assert.ok(compute({ opex: 60000, debt_svc: 90000, pgi: 0 }).error, "PGI positive");
});
