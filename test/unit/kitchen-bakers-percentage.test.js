// Baker's percentage: value-pin (calc-kitchen.js).
//
// computeBakersPercentage: flour is 100%; each ingredient weight = flour x percent / 100; total dough
//   = flour + water + salt + yeast + other; total percent = 100 + all the percents; per-piece = total
//   / pieces. Only the generic sweeps drove it. The per-ingredient weights and the total are authored
//   here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeBakersPercentage } from "../../calc-kitchen.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const G_PER_OZ = 28.349523125;

test("1000 g flour, 65% hydration, 2% salt, 1% yeast, 4 pieces", () => {
  const r = computeBakersPercentage({ flour_g: 1000, hydration_pct: 65, salt_pct: 2, yeast_pct: 1, other_pct: 0, pieces: 4 });
  assert.equal(r.water_g, 650, "flour x 65/100");
  assert.equal(r.salt_g, 20);
  assert.equal(r.yeast_g, 10);
  assert.equal(r.total_dough_g, 1000 + 650 + 20 + 10, "sum of ingredients");
  assert.equal(r.total_pct, 100 + 65 + 2 + 1);
  assert.equal(r.per_piece_g, 1680 / 4);
  assert.ok(near(r.water_oz, 650 / G_PER_OZ), "grams -> ounces");
});

test("Ingredient weights scale linearly with flour", () => {
  const a = computeBakersPercentage({ flour_g: 1000, hydration_pct: 65, salt_pct: 2 });
  const b = computeBakersPercentage({ flour_g: 2000, hydration_pct: 65, salt_pct: 2 });
  assert.ok(near(b.total_dough_g, a.total_dough_g * 2), "double flour, double dough");
});

test("Guards: non-positive flour, negative percents, non-integer pieces", () => {
  assert.ok(computeBakersPercentage({ flour_g: 0, hydration_pct: 65 }).error, "zero flour refused");
  assert.ok(computeBakersPercentage({ flour_g: 1000, hydration_pct: -5 }).error, "negative hydration refused");
  assert.ok(computeBakersPercentage({ flour_g: 1000, hydration_pct: 65, pieces: 2.5 }).error, "fractional pieces refused");
});
