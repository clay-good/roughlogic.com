// Block/sheave redirect resultant load (vector sum of two line tensions): value-pin (calc-rigging.js).
//
// computeBlockRedirectLoad: a block turning a line through a direction-change angle a sees a resultant on its
//   anchor of 2 x T x sin(a/2) (the two equal line tensions add as a vector). Only the generic sweeps drove it.
//   The resultant formula is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeBlockRedirectLoad } from "../../calc-rigging.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("1000 lb line, 90 deg turn -> 1414 lb resultant", () => {
  const r = computeBlockRedirectLoad({ line_tension_lb: 1000, direction_chg_deg: 90 });
  assert.ok(near(r.resultant_lb, 2 * 1000 * Math.sin(90 * Math.PI / 360)), "resultant = 2 T sin(a/2)");
  assert.ok(near(r.resultant_lb, 1414.2135623730949));
});

test("A 180 deg turn doubles the line tension; a 0 deg (straight) turn is zero", () => {
  const u = computeBlockRedirectLoad({ line_tension_lb: 1000, direction_chg_deg: 180 });
  assert.equal(u.resultant_lb, 2000, "a full reversal sees 2T on the anchor");
  const straight = computeBlockRedirectLoad({ line_tension_lb: 1000, direction_chg_deg: 0 });
  assert.equal(straight.resultant_lb, 0, "no direction change, no resultant");
});

test("The resultant grows with the turn angle (monotone over 0..180)", () => {
  const a = computeBlockRedirectLoad({ line_tension_lb: 1000, direction_chg_deg: 60 });
  const b = computeBlockRedirectLoad({ line_tension_lb: 1000, direction_chg_deg: 120 });
  assert.ok(b.resultant_lb > a.resultant_lb, "a sharper turn loads the anchor more");
  assert.ok(near(a.resultant_lb, 1000), "a 60 deg turn resultant equals the line tension");
});

test("Guards: non-positive tension, angle outside 0..180", () => {
  assert.ok(computeBlockRedirectLoad({ line_tension_lb: 0, direction_chg_deg: 90 }).error, "zero tension refused");
  assert.ok(computeBlockRedirectLoad({ line_tension_lb: 1000, direction_chg_deg: -10 }).error, "negative angle refused");
  assert.ok(computeBlockRedirectLoad({ line_tension_lb: 1000, direction_chg_deg: 190 }).error, "over 180 deg refused");
});
