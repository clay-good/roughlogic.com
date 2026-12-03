// Drinking fountain check: value-pin (calc-accessibility.js).
//
// computeDrinkingFountainCheck: 2010 ADA 211.2 requires at least two units -- one for a seated person
//   (spout 36 in maximum, 602.4) and one for a standing person (spout 38 in to 43 in, 602.7) -- or a
//   single bi-level unit complying with both. 602.5 sets the spout 15 in minimum from the vertical
//   support and 5 in maximum from the front edge; 602.6 requires a 4 in minimum water-stream height.
//   The window between 36 in and 38 in satisfies neither height. Only the generic sweeps drove it.
//   The two-unit rule, the two height windows, and the dead band are authored here from the standard,
//   not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeDrinkingFountainCheck as compute } from "../../calc-accessibility.js";

test("One ordinary fountain at 37 in falls in the dead band and fails the count", () => {
  const r = compute({ units_provided: 1, bi_level: "no", wheelchair_spout_in: 37, standing_spout_in: 37, spout_from_support_in: 15, spout_from_front_in: 5, water_flow_height_in: 4 });
  assert.ok(!r.count_ok, "one non-bi-level unit is never enough");
  assert.ok(!r.wheelchair_ok, "37 > 36 in max");
  assert.ok(!r.standing_ok && r.standing_too_low, "37 < 38 in min");
  assert.ok(r.single_height && r.in_dead_band, "both spouts in 36-38 dead band");
  assert.ok(!r.passes);
});

test("A bi-level unit substitutes for two; two separate units also pass the count", () => {
  const bi = compute({ units_provided: 1, bi_level: "yes", wheelchair_spout_in: 36, standing_spout_in: 40, spout_from_support_in: 15, spout_from_front_in: 5, water_flow_height_in: 4 });
  assert.ok(bi.count_ok && bi.substitution_used, "single bi-level substitutes");
  assert.ok(bi.passes, "36 in seated, 40 in standing, locations met");
  const two = compute({ units_provided: 2, bi_level: "no", wheelchair_spout_in: 36, standing_spout_in: 40, spout_from_support_in: 15, spout_from_front_in: 5, water_flow_height_in: 4 });
  assert.ok(two.count_ok && !two.substitution_used, "two units meet the count directly");
});

test("Location and flow rules: 15 in from support, 5 in from front, 4 in stream", () => {
  const r = compute({ units_provided: 2, bi_level: "no", wheelchair_spout_in: 36, standing_spout_in: 40, spout_from_support_in: 12, spout_from_front_in: 7, water_flow_height_in: 3 });
  assert.ok(!r.support_ok && Math.abs(r.support_deficit_in - 3) < 1e-9, "15 - 12");
  assert.ok(!r.front_ok && Math.abs(r.front_excess_in - 2) < 1e-9, "7 - 5");
  assert.ok(!r.flow_ok && Math.abs(r.flow_deficit_in - 1) < 1e-9, "4 - 3");
});

test("Guards: non-integer / under-one units, non-positive spouts, missing bi-level flag", () => {
  assert.ok(compute({ units_provided: 0, wheelchair_spout_in: 36, standing_spout_in: 40 }).error, "zero units refused");
  assert.ok(compute({ units_provided: 2, wheelchair_spout_in: 0, standing_spout_in: 40 }).error, "zero wheelchair spout refused");
  assert.ok(compute({ units_provided: 2, bi_level: "x", wheelchair_spout_in: 36, standing_spout_in: 40 }).error, "bi-level flag must be yes/no");
});
