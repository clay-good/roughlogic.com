// Stage-deck live load and leg / point utilization (IBC Table 1607.1): value-pin (calc-stageproduction.js).
//
// computeStageDeckLiveLoad: live = area x design psf; per leg = (live + dead)/legs; bearing = point/area.
//   Only the generic sweeps drove it. Values authored from the uniform-load relation, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeStageDeckLiveLoad as compute } from "../../calc-stageproduction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("4 x 8 deck, 4 legs, 150 psf, 60 lb dead, 1000 lb legs, 900 lb point on 4 sq in", () => {
  const r = compute({ length_ft: 4, width_ft: 8, legs: 4, design_psf: 150, deck_dead_lb: 60, leg_rating_lb: 1000, point_load_lb: 900, bearing_sqin: 4, deck_point_rating_lb: 1000 });
  assert.ok(near(r.deck_area_sqft, 32), "32 sq ft");
  assert.ok(near(r.live_load_lb, 32 * 150), "4800 lb uniform (150 psf stage floor)");
  assert.ok(near(r.total_load_lb, 4860), "+60 lb deck dead");
  assert.ok(near(r.load_per_leg_lb, 4860 / 4), "1215 lb per leg");
  assert.ok(near(r.leg_utilization_pct, 1215 / 1000 * 100), "121.5% of a 1000 lb leg");
  assert.ok(near(r.bearing_psi, 900 / 4), "225 psi bearing");
  assert.ok(near(r.point_utilization_pct, 900 / 1000 * 100), "90% of the point rating");
});

test("Guards: fractional legs, non-positive dimension", () => {
  assert.ok(compute({ length_ft: 4, width_ft: 8, legs: 3.5, leg_rating_lb: 1000 }).error, "whole legs");
  assert.ok(compute({ length_ft: 0, width_ft: 8, leg_rating_lb: 1000 }).error, "dimension positive");
});
