// Decimal inch to a binary tape-measure fraction: value-pin (calc-layout.js).
//
// computeDecimalToFraction: round to the nearest 1/den tick, split whole and reduced fraction, report the
//   rounding error. Only the generic sweeps drove it. Values authored from binary-fraction arithmetic,
//   not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeDecimalToFraction as compute } from "../../calc-layout.js";

const near = (a, b, tol = 1e-12) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("2.375 in to 1/16 -> 2-3/8 in exactly (no error)", () => {
  const r = compute({ value_in: 2.375, denominator: 16 });
  assert.equal(r.whole_in, 2);
  assert.equal(r.numerator, 3);
  assert.equal(r.reduced_denominator, 8, "6/16 reduced");
  assert.ok(near(r.decimal_value_in, 2.375), "exact");
  assert.ok(near(r.error_in, 0), "no rounding error");
  assert.equal(r.fraction_text, "2-3/8 in");
});

test("0.0625 in to 1/16 -> 1/16 in", () => {
  const r = compute({ value_in: 0.0625, denominator: 16 });
  assert.equal(r.numerator, 1);
  assert.equal(r.reduced_denominator, 16);
});

test("Rounding error is the rounded value minus the exact decimal", () => {
  const r = compute({ value_in: 0.1, denominator: 16 }); // 0.1*16 = 1.6 -> 2 ticks = 0.125
  assert.equal(r.numerator, 1);
  assert.equal(r.reduced_denominator, 8, "2/16 -> 1/8");
  assert.ok(near(r.error_in, 0.125 - 0.1), "0.025 in high");
});

test("Guard: only binary denominators", () => {
  assert.ok(compute({ value_in: 2.375, denominator: 10 }).error, "non-binary refused");
});
