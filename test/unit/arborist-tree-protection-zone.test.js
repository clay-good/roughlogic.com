// Tree protection zone: value-pin (calc-arborist.js).
//
// computeTreeProtectionZone: fence radius = radius factor x DBH (ft per inch of DBH); fenced area =
//   pi x radius^2. Only the generic sweeps drove it. The relations are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeTreeProtectionZone as compute } from "../../calc-arborist.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("20 in DBH, 1.0 ft/in factor -> 20 ft radius, 1256.6 sqft fenced", () => {
  const r = compute({ dbh_in: 20, radius_factor: 1.0 });
  assert.ok(near(r.radius_ft, 1.0 * 20), "factor x DBH = 20 ft");
  assert.ok(near(r.area_ft2, Math.PI * 20 * 20), "pi r^2 = 1256.6 sq ft");
});

test("Area grows with the square of the radius factor", () => {
  const f1 = compute({ dbh_in: 20, radius_factor: 1.0 }).area_ft2;
  const f1_5 = compute({ dbh_in: 20, radius_factor: 1.5 }).area_ft2;
  assert.ok(near(f1_5, f1 * 1.5 * 1.5), "1.5x radius -> 2.25x area");
});

test("Guards: non-positive DBH or radius factor", () => {
  assert.ok(compute({ dbh_in: 0, radius_factor: 1.0 }).error, "zero DBH refused");
  assert.ok(compute({ dbh_in: 20, radius_factor: 0 }).error, "zero factor refused");
});
