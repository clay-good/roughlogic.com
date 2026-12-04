// State-plane grid-to-ground reduction: value-pin (calc-survey.js).
//
// computeGridToGround: elevation factor EF = R/(R+h) with R = 20,906,000 ft; combined CF = gsf * EF;
//   ground = grid / CF. Only the generic sweeps drove it. Values authored from the NGS reduction, not
//   the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeGridToGround as compute } from "../../calc-survey.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

const R = 20906000;

test("grid 5000, gsf 0.9999, h 5000 ft -> ground 5001.696 ft", () => {
  const ef = R / (R + 5000);
  const cf = 0.9999 * ef;
  const r = compute({ grid_distance_ft: 5000, grid_scale_factor: 0.9999, ellipsoid_height_ft: 5000 });
  assert.ok(near(r.elevation_factor, ef), "EF = R/(R+h)");
  assert.ok(near(r.combined_factor, cf), "CF = gsf * EF");
  assert.ok(near(r.ground_distance_ft, 5000 / cf), "ground = grid / CF");
  assert.ok(Math.abs(r.ground_distance_ft - 5001.696) < 1e-3, "~5001.696 ft");
});

test("At the ellipsoid (h = 0) the elevation factor is exactly 1", () => {
  const r = compute({ grid_distance_ft: 1000, grid_scale_factor: 1, ellipsoid_height_ft: 0 });
  assert.ok(near(r.elevation_factor, 1), "EF = 1 at h = 0");
  assert.ok(near(r.ground_distance_ft, 1000), "ground = grid when CF = 1");
});

test("Guards: non-positive grid distance or grid scale factor", () => {
  assert.ok(compute({ grid_distance_ft: 0, grid_scale_factor: 1 }).error, "zero grid");
  assert.ok(compute({ grid_distance_ft: 1000, grid_scale_factor: 0 }).error, "zero gsf");
});
