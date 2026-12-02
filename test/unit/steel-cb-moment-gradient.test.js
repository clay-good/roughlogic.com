// AISC F1-1 lateral-torsional-buckling Cb factor: value-pin (calc-steel.js).
//
// computeSteelCb is the AISC 360 Eq. F1-1 moment-gradient factor
// Cb = 12.5*Mmax / (2.5*Mmax + 3*MA + 4*MB + 3*MC) on the absolute moments at
// the max and the quarter/mid/three-quarter points of the unbraced segment.
// Uniform moment gives 1.0; a simple-span UDL beam braced at its ends gives 1.14.
// Only the generic bounds sweeps drove it; no test pinned the values. They are
// the AISC F1-1 equation, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSteelCb } from "../../calc-steel.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Cb = 12.5 Mmax / (2.5 Mmax + 3 MA + 4 MB + 3 MC); the classic ~1.14", () => {
  const r = computeSteelCb({ mmax: 100, ma: 75, mb: 100, mc: 75 });
  assert.ok(near(r.cb, 12.5 * 100 / (2.5 * 100 + 3 * 75 + 4 * 100 + 3 * 75)), "F1-1 formula");
  assert.ok(Math.abs(r.cb - 1.1364) < 1e-4, `~1.136, got ${r.cb}`);
});

test("Uniform moment gives Cb = 1.0; a concentrated diagram goes higher", () => {
  const uniform = computeSteelCb({ mmax: 100, ma: 100, mb: 100, mc: 100 });
  assert.ok(Math.abs(uniform.cb - 1.0) < 1e-9, `uniform -> 1.0, got ${uniform.cb}`);
  const peaked = computeSteelCb({ mmax: 100, ma: 25, mb: 50, mc: 25 });
  assert.ok(peaked.cb > 1.14, `concentrated moment -> higher Cb, got ${peaked.cb}`);
  assert.ok(near(peaked.cb, 12.5 * 100 / (2.5 * 100 + 3 * 25 + 4 * 50 + 3 * 25)), "formula holds");
});

test("Absolute moments are used, so sign (curvature) does not change Cb", () => {
  const pos = computeSteelCb({ mmax: 100, ma: 75, mb: 100, mc: 75 });
  const signed = computeSteelCb({ mmax: 100, ma: -75, mb: -100, mc: -75 });
  assert.ok(near(signed.cb, pos.cb), "abs() -> same Cb");
});

test("Invalid inputs are refused", () => {
  assert.ok(computeSteelCb({ mmax: 0, ma: 0, mb: 0, mc: 0 }).error, "Mmax <= 0");
  assert.ok(computeSteelCb({ mmax: 100, ma: 150, mb: 50, mc: 50 }).error, "point moment exceeds Mmax");
  assert.ok(computeSteelCb({ mmax: 100, ma: 0, mb: 0, mc: 0 }).error, "all point moments zero is not a diagram");
});
