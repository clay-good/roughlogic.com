// Linear interpolation: value-pin (calc-cross.js).
//
// computeLinearInterpolation: y = y1 + (x - x1)(y2 - y1)/(x2 - x1); slope = (y2 - y1)/(x2 - x1);
//   flags extrapolation when x is outside [x1, x2]. Only the generic sweeps drove it. Values
//   authored from the straight-line relation, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeLinearInterpolation as compute } from "../../calc-cross.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Between (0,10) and (10,30), read x = 4", () => {
  const r = compute({ x1: 0, y1: 10, x2: 10, y2: 30, x: 4 });
  assert.ok(near(r.slope, (30 - 10) / (10 - 0)), "slope 2");
  assert.ok(near(r.y, 10 + 4 * 2), "y = 18");
  assert.equal(r.extrapolated, false, "4 is between 0 and 10");
});

test("A query outside the two points is flagged as extrapolation", () => {
  const r = compute({ x1: 0, y1: 10, x2: 10, y2: 30, x: 15 });
  assert.ok(near(r.y, 10 + 15 * 2), "y = 40");
  assert.equal(r.extrapolated, true, "15 is outside [0,10]");
  assert.ok(near(r.x_lo, 0) && near(r.x_hi, 10), "range reported");
});

test("Guards: equal reference x-values", () => {
  assert.ok(compute({ x1: 5, y1: 10, x2: 5, y2: 30, x: 5 }).error, "x1 must differ from x2");
});
