// Flow continuity (velocity through a size change): value-pin (calc-plumbing.js).
//
// computeFlowContinuity: for constant flow, area x velocity is constant, and area goes as diameter
//   squared, so V2 = V1 (D1/D2)^2; ratio = V2/V1. Only the generic sweeps drove it. The square-of-
//   diameter continuity relation is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeFlowContinuity } from "../../calc-plumbing.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("8 ft/s through a 4 in -> 2 in reducer -> 32 ft/s (4x)", () => {
  const r = computeFlowContinuity({ V1_fps: 8, D1_in: 4, D2_in: 2 });
  assert.ok(near(r.V2_fps, 8 * (4 / 2) ** 2), "V2 = V1 (D1/D2)^2");
  assert.equal(r.V2_fps, 32);
  assert.ok(near(r.ratio, 4), "V2 / V1");
  assert.equal(r.reducing, true, "D2 < D1");
});

test("Expanding to a larger pipe slows the flow", () => {
  const r = computeFlowContinuity({ V1_fps: 8, D1_in: 2, D2_in: 4 });
  assert.ok(near(r.V2_fps, 8 * (2 / 4) ** 2), "quarter speed");
  assert.equal(r.reducing, false);
});

test("Guards: non-positive velocity or diameters", () => {
  assert.ok(computeFlowContinuity({ V1_fps: 0, D1_in: 4, D2_in: 2 }).error, "zero velocity refused");
  assert.ok(computeFlowContinuity({ V1_fps: 8, D1_in: 0, D2_in: 2 }).error, "zero D1 refused");
  assert.ok(computeFlowContinuity({ V1_fps: 8, D1_in: 4, D2_in: 0 }).error, "zero D2 refused");
});
