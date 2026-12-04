// Transverse wind load on a conductor and pole: value-pin (calc-lineworker.js).
//
// computeTransverseWindLoadConductor: force on a conductor = pressure x (diameter/12) x wind span;
//   force on a tapered pole = pressure x mean-diameter area, resultant at the trapezoid centroid
//   h/3 x (B + 2T)/(B + T); groundline moment = sum(force x height). Only the generic sweeps drove
//   it. Values authored from the wind-load relations, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeTransverseWindLoadConductor as compute } from "../../calc-lineworker.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("9 psf on one Drake at a 400 ft wind span, 38 ft up, on a 8/12 in x 39 ft pole", () => {
  const r = compute({ wind_pressure_psf: 9, conductor_diameter_in: 1.108, wind_span_ft: 400, conductor_count: 1, conductor_height_ft: 38, pole_top_diameter_in: 8, pole_groundline_diameter_in: 12, pole_height_above_ground_ft: 39 });
  assert.ok(near(r.conductor_force_lb, 9 * (1.108 / 12) * 400), "332.4 lb on the conductor");
  assert.ok(near(r.conductor_moment_ftlb, 332.4 * 38), "12,631 ft-lb");
  assert.ok(near(r.pole_projected_area_ft2, ((8 + 12) / 2 / 12) * 39), "32.5 sq ft");
  assert.ok(near(r.pole_force_lb, 9 * 32.5), "292.5 lb on the pole");
  assert.ok(near(r.pole_resultant_height_ft, 39 / 3 * (12 + 2 * 8) / (12 + 8)), "18.2 ft centroid, below mid-height");
  assert.ok(near(r.groundline_moment_ftlb, 332.4 * 38 + 292.5 * 18.2), "17,955 ft-lb total");
});

test("Wind load per foot is diameter/12 times pressure; the pole's share is non-trivial", () => {
  const r = compute({ wind_pressure_psf: 9, conductor_diameter_in: 1.108, wind_span_ft: 400, conductor_count: 1, conductor_height_ft: 38, pole_top_diameter_in: 8, pole_groundline_diameter_in: 12, pole_height_above_ground_ft: 39 });
  assert.ok(near(r.conductor_force_per_ft_lb, 9 * 1.108 / 12), "0.831 lb/ft");
  assert.ok(near(r.pole_share_pct, 5323.5 / 17954.7 * 100), "~30% of the moment");
});

test("Guards: non-positive wind span, half-entered pole", () => {
  assert.ok(compute({ wind_pressure_psf: 9, conductor_diameter_in: 1.108, wind_span_ft: 0, conductor_height_ft: 38 }).error, "wind span positive");
  assert.ok(compute({ wind_pressure_psf: 9, conductor_diameter_in: 1.108, wind_span_ft: 400, conductor_height_ft: 38, pole_top_diameter_in: 8 }).error, "all three pole dims or none");
});
