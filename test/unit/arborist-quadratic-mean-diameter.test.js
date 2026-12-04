// Quadratic mean diameter from a tally: value-pin (calc-arborist.js).
//
// computeQuadraticMeanDiameter: QMD = sqrt(sum(d^2) / n) -- the diameter of the tree of average basal area,
//   always at or above the arithmetic mean. Accepts bare diameters or diameter:count tokens. Only the generic
//   sweeps drove it. The QMD relation is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeQuadraticMeanDiameter as compute } from "../../calc-arborist.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Tally 8,10,10,12,14 -> QMD 10.99 in, arithmetic mean 10.8 in, 5 trees", () => {
  const r = compute({ tally: "8, 10, 10, 12, 14" });
  const ss = 8 * 8 + 10 * 10 + 10 * 10 + 12 * 12 + 14 * 14;
  assert.ok(near(r.qmd_in, Math.sqrt(ss / 5)), "sqrt(sum d^2 / n)");
  assert.ok(near(r.arithmetic_mean_in, 54 / 5), "mean = 10.8 in");
  assert.equal(r.tree_count, 5, "five trees tallied");
  assert.ok(r.qmd_in > r.arithmetic_mean_in, "QMD is above the arithmetic mean");
});

test("diameter:count classes expand to that many trees", () => {
  const r = compute({ tally: "12:40" });
  assert.equal(r.tree_count, 40, "12:40 is 40 trees of 12 in");
  assert.ok(near(r.qmd_in, 12), "a single class has QMD equal to its diameter");
});

test("Guards: empty tally, bad token", () => {
  assert.ok(compute({ tally: "" }).error, "empty tally refused");
  assert.ok(compute({ tally: "12, oops" }).error, "non-numeric token refused");
});
