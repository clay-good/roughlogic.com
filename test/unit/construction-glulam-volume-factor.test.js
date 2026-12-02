// NDS 5.3.6 glulam volume factor Cv: value-pin (calc-construction.js).
//
// computeGlulamVolumeFactor is the NDS 2018 §5.3.6 volume factor
// Cv = (21/L)^(1/x) * (12/d)^(1/x) * (5.125/b)^(1/x), capped at 1.0, with L the
// length between points of zero moment (ft), d and b the depth and width (in), and
// x = 10 for softwoods / 20 for Southern Pine. Only the generic bounds sweeps drove
// it; no test pinned the values. These are the NDS 5.3.6 reference dimensions and
// exponents, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeGlulamVolumeFactor } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Example 20 ft x 18 in deep softwood beam: Cv ~ 0.965", () => {
  const r = computeGlulamVolumeFactor({ span_ft: 20, depth_in: 18, width_in: 5.125, x: 10, kl: 1.0 });
  const raw = Math.pow(21 / 20, 1 / 10) * Math.pow(12 / 18, 1 / 10) * Math.pow(5.125 / 5.125, 1 / 10);
  assert.ok(near(r.cv, raw), "Cv = product of the three ratio terms");
  assert.ok(Math.abs(r.cv - 0.96496) < 0.0001, `Cv ~0.965, got ${r.cv}`);
  assert.ok(near(r.reduction_pct, (1 - r.cv) * 100), "reduction = (1 - Cv) * 100 ~ 3.5%");
  assert.equal(r.capped, false, "below 1.0, not capped");
});

test("At the reference dimensions 21 ft / 12 in / 5.125 in, Cv is exactly 1.0", () => {
  const r = computeGlulamVolumeFactor({ span_ft: 21, depth_in: 12, width_in: 5.125, x: 10, kl: 1.0 });
  assert.ok(near(r.cv, 1.0), "all three ratios are 1 -> Cv = 1.0");
  assert.ok(near(r.reduction_pct, 0), "no reduction at the reference size");
});

test("A beam smaller than the reference is capped at Cv = 1.0", () => {
  const r = computeGlulamVolumeFactor({ span_ft: 10, depth_in: 6, width_in: 3, x: 10, kl: 1.0 });
  assert.ok(near(r.cv, 1.0), "raw > 1 is capped to 1.0");
  assert.equal(r.capped, true, "capped flag set");
  assert.ok(near(r.reduction_pct, 0), "no bending reduction when capped");
});

test("Southern Pine (x = 20) softens the reduction versus softwood (x = 10)", () => {
  const dims = { span_ft: 20, depth_in: 18, width_in: 5.125, kl: 1.0 };
  const soft = computeGlulamVolumeFactor({ ...dims, x: 10 }).cv;
  const sp = computeGlulamVolumeFactor({ ...dims, x: 20 }).cv;
  assert.ok(sp > soft, "the 1/20 exponent gives a Cv closer to 1.0");
  const raw20 = Math.pow(21 / 20, 1 / 20) * Math.pow(12 / 18, 1 / 20) * Math.pow(5.125 / 5.125, 1 / 20);
  assert.ok(near(sp, raw20), "x = 20 recompute");
});

test("A larger stressed volume gives a smaller Cv", () => {
  const base = computeGlulamVolumeFactor({ span_ft: 20, depth_in: 18, width_in: 5.125, x: 10, kl: 1.0 }).cv;
  const deeper = computeGlulamVolumeFactor({ span_ft: 20, depth_in: 30, width_in: 5.125, x: 10, kl: 1.0 }).cv;
  const longer = computeGlulamVolumeFactor({ span_ft: 40, depth_in: 18, width_in: 5.125, x: 10, kl: 1.0 }).cv;
  assert.ok(deeper < base, "a deeper beam has a lower Cv");
  assert.ok(longer < base, "a longer beam has a lower Cv");
});

test("An exponent other than 10 or 20, and non-positive dimensions, are refused", () => {
  assert.ok(computeGlulamVolumeFactor({ span_ft: 20, depth_in: 18, width_in: 5.125, x: 15, kl: 1.0 }).error, "x = 15 refused (only 10 or 20)");
  assert.ok(computeGlulamVolumeFactor({ span_ft: 0, depth_in: 18, width_in: 5.125, x: 10, kl: 1.0 }).error, "zero span refused");
  assert.ok(computeGlulamVolumeFactor({ span_ft: 20, depth_in: 0, width_in: 5.125, x: 10, kl: 1.0 }).error, "zero depth refused");
});
