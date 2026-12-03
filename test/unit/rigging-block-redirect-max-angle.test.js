// Maximum block redirect angle for a given WLL (inverse of the resultant): value-pin (calc-rigging.js).
//
// computeBlockRedirectMaxAngle: inverting resultant = 2 T sin(a/2) = WLL gives max angle = 2 x asin(WLL/(2T)).
//   The resultant peaks at 2T (a 180 deg turn), so a block rated for >= 2T handles any angle (unlimited).
//   Only the generic sweeps drove it. The inverse is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeBlockRedirectMaxAngle } from "../../calc-rigging.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("1000 lb line, WLL = 1414 lb -> 90 deg max", () => {
  const r = computeBlockRedirectMaxAngle({ line_tension_lb: 1000, block_wll_lb: 1414.213562373095 });
  assert.ok(near(r.max_angle_deg, 2 * Math.asin(1414.213562373095 / (2 * 1000)) * 180 / Math.PI), "max = 2 asin(WLL/2T)");
  assert.ok(near(r.max_angle_deg, 90));
  assert.ok(near(r.resultant_at_max_lb, 2 * 1000 * Math.sin(r.max_angle_deg * Math.PI / 360)), "resultant at the max equals the WLL");
  assert.ok(near(r.resultant_at_max_lb, 1414.213562373095));
  assert.equal(r.unlimited, false);
});

test("A block rated for 2T or more handles any redirect up to 180 deg", () => {
  const r = computeBlockRedirectMaxAngle({ line_tension_lb: 1000, block_wll_lb: 2500 });
  assert.equal(r.unlimited, true, "WLL >= 2T -> unlimited");
  assert.equal(r.max_angle_deg, 180);
});

test("Max angle round-trips with the forward resultant formula", () => {
  const r = computeBlockRedirectMaxAngle({ line_tension_lb: 1200, block_wll_lb: 1800 });
  const resultantAtMax = 2 * 1200 * Math.sin(r.max_angle_deg * Math.PI / 360);
  assert.ok(near(resultantAtMax, 1800, 1e-6), "the resultant at the max angle equals the WLL");
});

test("Guards: non-positive tension or WLL", () => {
  assert.ok(computeBlockRedirectMaxAngle({ line_tension_lb: 0, block_wll_lb: 1414 }).error, "zero tension refused");
  assert.ok(computeBlockRedirectMaxAngle({ line_tension_lb: 1000, block_wll_lb: 0 }).error, "zero WLL refused");
});
