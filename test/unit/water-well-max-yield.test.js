// Well maximum sustainable yield: value-pin (calc-water.js).
//
// computeWellMaxYield: inverse of specific capacity = discharge / drawdown, so max yield = specific
//   capacity x allowable drawdown; a specific capacity under 0.5 gpm/ft is flagged marginal. Only the
//   generic sweeps drove it. The product and the 0.5 flag are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeWellMaxYield } from "../../calc-water.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("1.0 gpm/ft over 30 ft of drawdown -> 30 gpm", () => {
  const r = computeWellMaxYield({ specific_capacity_gpm_ft: 1.0, allowable_drawdown_ft: 30 });
  assert.ok(near(r.max_yield_gpm, 30), "1.0 x 30");
  assert.ok(!r.marginal, "1.0 gpm/ft is not marginal");
});

test("A specific capacity under 0.5 gpm/ft is flagged marginal", () => {
  const r = computeWellMaxYield({ specific_capacity_gpm_ft: 0.4, allowable_drawdown_ft: 50 });
  assert.ok(near(r.max_yield_gpm, 20), "0.4 x 50");
  assert.ok(r.marginal, "0.4 < 0.5");
});

test("Guards: non-positive specific capacity or drawdown", () => {
  assert.ok(computeWellMaxYield({ specific_capacity_gpm_ft: 0, allowable_drawdown_ft: 30 }).error, "zero specific capacity refused");
  assert.ok(computeWellMaxYield({ specific_capacity_gpm_ft: 1.0, allowable_drawdown_ft: 0 }).error, "zero drawdown refused");
});
