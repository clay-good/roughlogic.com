// Critical root zone encroachment: value-pin (calc-arborist.js).
//
// computeTreeCrzEncroachment: CRZ radius = factor x DBH; a straight limit line at distance d (< radius) from
//   the trunk cuts off a circular segment of area r^2 acos(d/r) - d sqrt(r^2 - d^2); encroachment% = segment
//   / (pi r^2) x 100, compared to the species tolerance (tolerant 40 / intermediate 30 / sensitive 20). Only
//   the generic sweeps drove it. The circular-segment geometry is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeTreeCrzEncroachment as compute } from "../../calc-arborist.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("20 in DBH, 1.0 factor, limit 5 ft, intermediate -> 20 ft radius, 34.3% encroached, over the 30% tolerance", () => {
  const r = compute({ dbh_in: 20, radius_factor: 1.0, limit_distance_ft: 5, species_tolerance: "intermediate" });
  const rad = 20, area = Math.PI * 400;
  const seg = rad * rad * Math.acos(5 / rad) - 5 * Math.sqrt(rad * rad - 25);
  assert.ok(near(r.radius_ft, rad), "factor x DBH = 20 ft");
  assert.ok(near(r.segment_ft2, seg), "circular segment area");
  assert.ok(near(r.encroach_pct, seg / area * 100), "segment / full area = 34.3%");
  assert.equal(r.threshold_pct, 30, "intermediate tolerance 30%");
  assert.equal(r.over_tolerance, true, "34.3% > 30%");
});

test("A limit line at or beyond the radius does not encroach", () => {
  const r = compute({ dbh_in: 20, radius_factor: 1.0, limit_distance_ft: 25, species_tolerance: "intermediate" });
  assert.ok(near(r.encroach_pct, 0), "25 ft > 20 ft radius -> no encroachment");
});

test("Guards: non-positive DBH/factor, negative limit, bad tolerance", () => {
  assert.ok(compute({ dbh_in: 0, radius_factor: 1.0, limit_distance_ft: 5 }).error, "zero DBH refused");
  assert.ok(compute({ dbh_in: 20, radius_factor: 1.0, limit_distance_ft: -1 }).error, "negative limit refused");
  assert.ok(compute({ dbh_in: 20, radius_factor: 1.0, limit_distance_ft: 5, species_tolerance: "fussy" }).error, "bad tolerance refused");
});
