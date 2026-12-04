// Wireway conductor fill (NEC 376.22): value-pin (calc-electrical.js).
//
// computeWirewayFill: interior = W x H; allowed = 0.20 x interior; used% = conductor area / interior
//   x 100; over 30 current-carrying conductors triggers the ampacity adjustment. Authored from NEC
//   376.22, not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeWirewayFill as compute } from "../../calc-electrical.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("6x6 wireway, 5 in^2 conductor, 35 CCC", () => {
  const r = compute({ width_in: 6, height_in: 6, conductor_area_in2: 5, ccc_count: 35 });
  assert.ok(near(r.interior_in2, 36), "6 x 6");
  assert.ok(near(r.allowed_in2, 7.2), "20% of 36");
  assert.ok(near(r.used_pct, 5 / 36 * 100), "13.89%");
  assert.equal(r.area_ok, true, "5 <= 7.2");
  assert.equal(r.over_30, true, "35 > 30 triggers adjustment");
});

test("Area over 20% fails the fill limit", () => {
  const r = compute({ width_in: 6, height_in: 6, conductor_area_in2: 8, ccc_count: 10 });
  assert.equal(r.area_ok, false, "8 > 7.2");
  assert.equal(r.over_30, false, "10 <= 30");
});

test("Guards: nonpositive dimension, missing conductor area", () => {
  assert.ok(compute({ width_in: 0, height_in: 6, conductor_area_in2: 5 }).error, "width > 0");
  assert.ok(compute({ width_in: 6, height_in: 6, conductor_area_in2: 0 }).error, "area required");
});
