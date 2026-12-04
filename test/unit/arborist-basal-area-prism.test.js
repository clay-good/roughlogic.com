// Prism-cruise basal area: value-pin (calc-arborist.js).
//
// computeBasalAreaPrism: basal area per acre = BAF x in-tree count; per-tree basal area = 0.005454 x DBH^2
//   (0.005454 = pi/(4 x 144), sq ft of a circle of DBH inches); trees per acre represented by one in tree =
//   BAF / per-tree BA. Only the generic sweeps drove it. The variable-radius-plot relations are authored
//   here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeBasalAreaPrism as compute } from "../../calc-arborist.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("BAF 10, 8 trees in, 14 in DBH -> 80 sqft/ac BA, 1.069 per-tree BA, 9.35 TPA", () => {
  const r = compute({ baf: 10, in_tree_count: 8, dbh_in: 14 });
  assert.ok(near(r.basal_area_per_acre, 10 * 8), "BAF x count = 80 sq ft/ac");
  assert.ok(near(r.per_tree_ba, 0.005454 * 14 * 14), "0.005454 DBH^2 = 1.069 sq ft");
  assert.ok(near(r.trees_per_acre, 10 / (0.005454 * 14 * 14)), "BAF / per-tree BA");
  assert.ok(near(r.trees_per_acre, 9.3547, 1e-4), "~9.35 TPA for a 14 in tree at BAF 10");
});

test("Per-tree basal area grows with the square of DBH", () => {
  const d10 = compute({ baf: 10, in_tree_count: 1, dbh_in: 10 }).per_tree_ba;
  const d20 = compute({ baf: 10, in_tree_count: 1, dbh_in: 20 }).per_tree_ba;
  assert.ok(near(d20, 4 * d10), "double DBH -> 4x basal area");
});

test("Guards: non-positive BAF or DBH, negative count", () => {
  assert.ok(compute({ baf: 0, in_tree_count: 8, dbh_in: 14 }).error, "zero BAF refused");
  assert.ok(compute({ baf: 10, in_tree_count: 8, dbh_in: 0 }).error, "zero DBH refused");
  assert.ok(compute({ baf: 10, in_tree_count: -1, dbh_in: 14 }).error, "negative count refused");
});
