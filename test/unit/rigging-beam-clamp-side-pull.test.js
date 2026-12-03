// Beam-clamp side pull from a sling-leg tension (vector resolution): value-pin (calc-rigging.js).
//
// computeBeamClampSidePull: for a leg tension T at angle th above horizontal, the vertical component is
//   T x sin(th) and the horizontal (side-pull) component is T x cos(th); the resultant is T. Utilizations
//   are each component over its rating. Only the generic sweeps drove it. The vector resolution is authored
//   here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeBeamClampSidePull } from "../../calc-rigging.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("1000 lb leg at 60 deg, 2000 lb vertical WLL, 600 lb side rating", () => {
  const r = computeBeamClampSidePull({ leg_tension_lb: 1000, leg_angle_deg: 60, vertical_wll_lb: 2000, side_pull_lb: 600 });
  assert.ok(near(r.vertical_lb, 1000 * Math.sin(60 * Math.PI / 180)), "vertical = T sin(th)");
  assert.ok(near(r.vertical_lb, 866.0254037844386));
  assert.ok(near(r.horizontal_lb, 1000 * Math.cos(60 * Math.PI / 180)), "horizontal = T cos(th)");
  assert.ok(near(r.horizontal_lb, 500, 1e-9));
  assert.ok(near(r.resultant_lb, 1000), "resultant is the full leg tension");
  assert.ok(near(r.pull_from_vertical_deg, 30), "90 - 60 deg off vertical");
  assert.ok(near(r.vertical_util_pct, 866.0254037844386 / 2000 * 100));
  assert.ok(near(r.horizontal_util_pct, 500 / 600 * 100), "side-pull utilization against the rating");
  assert.equal(r.ok, true);
  assert.equal(r.needs_rerig, false);
});

test("A straight-vertical leg (90 deg) has no side pull", () => {
  const r = computeBeamClampSidePull({ leg_tension_lb: 1000, leg_angle_deg: 90, vertical_wll_lb: 2000, side_pull_lb: 600 });
  assert.equal(r.horizontal_lb, 0, "cos(90) side pull is exactly zero");
  assert.ok(near(r.vertical_lb, 1000));
});

test("A horizontal component on an unrated clamp forces a re-rig", () => {
  const r = computeBeamClampSidePull({ leg_tension_lb: 1000, leg_angle_deg: 60, vertical_wll_lb: 2000, side_pull_lb: 0 });
  assert.equal(r.horizontal_rated, false, "no side-pull rating entered");
  assert.equal(r.needs_rerig, true, "a side pull on an unrated clamp is not acceptable");
  assert.equal(r.ok, false);
});

test("Guards: non-positive tension, angle outside (0,90], non-positive vertical WLL", () => {
  assert.ok(computeBeamClampSidePull({ leg_tension_lb: 0, leg_angle_deg: 60, vertical_wll_lb: 2000 }).error, "zero tension refused");
  assert.ok(computeBeamClampSidePull({ leg_tension_lb: 1000, leg_angle_deg: 0, vertical_wll_lb: 2000 }).error, "0 deg refused");
  assert.ok(computeBeamClampSidePull({ leg_tension_lb: 1000, leg_angle_deg: 95, vertical_wll_lb: 2000 }).error, "over 90 deg refused");
  assert.ok(computeBeamClampSidePull({ leg_tension_lb: 1000, leg_angle_deg: 60, vertical_wll_lb: 0 }).error, "zero WLL refused");
});
