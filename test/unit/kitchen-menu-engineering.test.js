// Menu engineering (Kasavana-Smith quadrants): value-pin (calc-kitchen.js).
//
// computeMenuEngineering: contribution margin = price - food cost; popularity share = units / total;
//   popularity threshold = (1/item count) x 0.70; an item is high-margin if CM >= average margin and
//   high-popularity if share >= threshold, giving Star / Plowhorse / Puzzle / Dog. Only the generic
//   sweeps drove it. The margin, the share, and the 70% threshold are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeMenuEngineering } from "../../calc-kitchen.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("$12 price, $4 cost, 100 of 1000 units, 10 items, $6 avg margin -> Star", () => {
  const r = computeMenuEngineering({ units_sold: 100, menu_price: 12, food_cost: 4, total_units: 1000, item_count: 10, average_margin: 6 });
  assert.equal(r.contribution_margin, 8, "price - food cost");
  assert.ok(near(r.popularity_share, 100 / 1000), "units / total");
  assert.ok(near(r.popularity_threshold, (1 / 10) * 0.70), "(1/items) x 0.70");
  assert.equal(r.high_margin, true);
  assert.equal(r.high_pop, true);
  assert.equal(r.quadrant, "Star");
});

test("The other three quadrants", () => {
  // high pop, low margin -> Plowhorse
  assert.equal(computeMenuEngineering({ units_sold: 200, menu_price: 7, food_cost: 4, total_units: 1000, item_count: 10, average_margin: 6 }).quadrant, "Plowhorse");
  // low pop, high margin -> Puzzle
  assert.equal(computeMenuEngineering({ units_sold: 20, menu_price: 20, food_cost: 4, total_units: 1000, item_count: 10, average_margin: 6 }).quadrant, "Puzzle");
  // low pop, low margin -> Dog
  assert.equal(computeMenuEngineering({ units_sold: 20, menu_price: 7, food_cost: 4, total_units: 1000, item_count: 10, average_margin: 6 }).quadrant, "Dog");
});

test("Guards: price below food cost, non-positive total/items, fractional item count", () => {
  assert.ok(computeMenuEngineering({ units_sold: 100, menu_price: 3, food_cost: 4, total_units: 1000, item_count: 10 }).error, "negative margin refused");
  assert.ok(computeMenuEngineering({ units_sold: 100, menu_price: 12, food_cost: 4, total_units: 0, item_count: 10 }).error, "zero total refused");
  assert.ok(computeMenuEngineering({ units_sold: 100, menu_price: 12, food_cost: 4, total_units: 1000, item_count: 2.5 }).error, "fractional items refused");
});
