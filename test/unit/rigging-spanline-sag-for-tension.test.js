// Minimum spanline sag for an allowable anchor tension (inverse of the parabola): value-pin (calc-rigging.js).
//
// computeSpanlineSagForTension inverts the support-tension relation: with moment M = w L^2/8 + P L/4 and
//   support vertical V = w L/2 + P/2, the least sag before the support tension reaches T_allow is
//   d_min = M / sqrt(T_allow^2 - V^2); the horizontal tension there is M / d_min. T_allow must exceed V.
//   Only the generic sweeps drove it. The inverse is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSpanlineSagForTension, computeSpanlineSagTension } from "../../calc-rigging.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("100 ft, 10 lb/ft, 2000 lb allowable -> 6.455 ft min sag", () => {
  const r = computeSpanlineSagForTension({ span_ft: 100, load_lb_per_ft: 10, allowable_tension_lb: 2000 });
  const M = 10 * 100 * 100 / 8, V = 10 * 100 / 2;
  assert.ok(near(r.vertical_reaction_lb, V), "support vertical = w L / 2");
  assert.equal(r.vertical_reaction_lb, 500);
  assert.ok(near(r.min_sag_ft, M / Math.sqrt(2000 * 2000 - V * V)), "d_min = M / sqrt(T^2 - V^2)");
  assert.ok(near(r.min_sag_ft, 6.454972243679028));
  assert.ok(near(r.horizontal_tension_lb, M / r.min_sag_ft), "H = M / d_min");
  assert.ok(near(r.sag_ratio, r.min_sag_ft / 100));
  assert.equal(r.shallow, true);
});

test("Round-trips with the forward tile: the min sag yields exactly the allowable support tension", () => {
  const r = computeSpanlineSagForTension({ span_ft: 100, load_lb_per_ft: 10, allowable_tension_lb: 2000 });
  const fwd = computeSpanlineSagTension({ span_ft: 100, load_lb_per_ft: 10, sag_ft: r.min_sag_ft });
  assert.ok(near(fwd.support_tension_lb, 2000, 1e-6), "the forward support tension at d_min equals the allowable");
});

test("A higher allowable tension permits a tighter (smaller) sag", () => {
  const low = computeSpanlineSagForTension({ span_ft: 100, load_lb_per_ft: 10, allowable_tension_lb: 2000 });
  const high = computeSpanlineSagForTension({ span_ft: 100, load_lb_per_ft: 10, allowable_tension_lb: 4000 });
  assert.ok(high.min_sag_ft < low.min_sag_ft, "more allowable tension, less sag needed");
});

test("Guards: allowable not exceeding the support vertical reaction; non-positive span", () => {
  assert.ok(computeSpanlineSagForTension({ span_ft: 100, load_lb_per_ft: 10, allowable_tension_lb: 400 }).error, "T below the vertical reaction (500) refused");
  assert.ok(computeSpanlineSagForTension({ span_ft: 0, load_lb_per_ft: 10, allowable_tension_lb: 2000 }).error, "zero span refused");
  assert.ok(computeSpanlineSagForTension({ span_ft: 100, load_lb_per_ft: 0, allowable_tension_lb: 2000 }).error, "no load refused");
});
