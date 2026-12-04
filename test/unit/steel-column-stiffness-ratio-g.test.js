// Alignment-chart joint stiffness ratio G: value-pin (calc-steel.js).
//
// computeSteelColumnStiffnessRatioG: G = sum(I/L)_columns / sum(I/L)_girders at a joint (E cancels); the
//   girder stiffness carries a far-end modifier (rigid 1.0, braced pinned 1.5 / fixed 2.0, sway pinned 0.5 /
//   fixed 0.67). Only the generic sweeps drove it. The relation is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSteelColumnStiffnessRatioG as compute } from "../../calc-steel.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Two columns (I 800, 12 ft) over two girders (I 1200, 24 ft), rigid -> col 133.3, girder 100, G 1.33", () => {
  const r = compute({ ic1: 800, lc1: 12, ic2: 800, lc2: 12, ig1: 1200, lg1: 24, ig2: 1200, lg2: 24, girder_far_end: "rigid" });
  assert.ok(near(r.col_stiffness, 800 / 12 + 800 / 12), "sum I/L columns = 133.3");
  assert.ok(near(r.girder_stiffness, (1200 / 24 + 1200 / 24) * 1.0), "sum I/L girders x 1.0 = 100");
  assert.ok(near(r.g_ratio, (800 / 12 + 800 / 12) / ((1200 / 24 + 1200 / 24) * 1.0)), "G = 1.333");
  assert.equal(r.girder_modifier, 1.0);
});

test("A sway-frame pinned far end (modifier 0.5) raises G above the rigid case", () => {
  const rigid = compute({ ic1: 800, lc1: 12, ig1: 1200, lg1: 24, girder_far_end: "rigid" }).g_ratio;
  const sway = compute({ ic1: 800, lc1: 12, ig1: 1200, lg1: 24, girder_far_end: "sway_pinned" }).g_ratio;
  assert.ok(near(sway, rigid / 0.5), "softer girder (x0.5) doubles G");
});

test("Guards: unknown far-end condition, no columns, no girders", () => {
  assert.ok(compute({ ic1: 800, lc1: 12, ig1: 1200, lg1: 24, girder_far_end: "floppy" }).error, "bad far-end refused");
  assert.ok(compute({ ig1: 1200, lg1: 24, girder_far_end: "rigid" }).error, "no columns refused");
  assert.ok(compute({ ic1: 800, lc1: 12, girder_far_end: "rigid" }).error, "no girders refused");
});
