// Pull-box sizing (NEC 314.28): value-pin (calc-elecdesign.js).
//
// computePullBoxSizing: straight pull >= 8 x largest raceway; angle/U pull >= 6 x largest + sum of the other
//   raceways in that row; between-entries >= 6 x largest. Only the generic sweeps drove it. The minimums are
//   authored here from the NEC, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computePullBoxSizing as compute } from "../../calc-elecdesign.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("3 in largest, 2 in of others, angle pull -> straight 24, angle 20, between 18; angle governs", () => {
  const r = compute({ pull_type: "angle", largest_raceway_in: 3, other_raceways_in: 2 });
  assert.ok(near(r.straight_min, 8 * 3), "8x = 24 in");
  assert.ok(near(r.angle_min, 6 * 3 + 2), "6x + others = 20 in");
  assert.ok(near(r.between, 6 * 3), "between entries = 18 in");
  assert.ok(near(r.governing, 6 * 3 + 2), "angle pull governs here");
});

test("A straight pull uses the 8x rule", () => {
  const r = compute({ pull_type: "straight", largest_raceway_in: 3 });
  assert.ok(near(r.governing, 8 * 3), "8 x largest");
});

test("A U pull is treated as an angle pull (not the shorter straight rule)", () => {
  const r = compute({ pull_type: "u", largest_raceway_in: 3, other_raceways_in: 2 });
  assert.equal(r.pull_type, "angle", "U maps to angle");
  assert.ok(near(r.governing, 6 * 3 + 2));
});

test("Guards: non-positive largest raceway, negative others", () => {
  assert.ok(compute({ pull_type: "angle", largest_raceway_in: 0 }).error, "zero raceway refused");
  assert.ok(compute({ pull_type: "angle", largest_raceway_in: 3, other_raceways_in: -1 }).error, "negative others refused");
});
