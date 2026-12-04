// Fireplace flue area (IRC R1003.15.1 Option 1): value-pin (calc-masonry.js).
//
// computeFireplaceFlueArea: required = opening area / divisor (round 1/12, square and <2:1 1/10, >=2:1
//   1/8); actual = pi d^2/4 round or a*b rectangular. Only the generic sweeps drove it. Values authored
//   from IRC R1003.15.1, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeFireplaceFlueArea as compute } from "../../calc-masonry.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("36x29 opening, square 11.5x11.5 liner (1/10)", () => {
  const r = compute({ opening_width_in: 36, opening_height_in: 29, flue_shape: "rectangular", flue_inside_a_in: 11.5, flue_inside_b_in: 11.5, chimney_height_ft: 20 });
  assert.ok(near(r.opening_area_sqin, 36 * 29), "opening 1044 sq in");
  assert.equal(r.divisor, 10, "square gets 1/10");
  assert.ok(near(r.required_area_sqin, 1044 / 10), "required 104.4 sq in");
  assert.ok(near(r.actual_area_sqin, 11.5 * 11.5), "net 132.25 sq in");
  assert.ok(near(r.surplus_sqin, 11.5 * 11.5 - 1044 / 10), "27.85 to spare");
  assert.equal(r.adequate, true);
  assert.ok(near(r.min_round_dia_in, Math.sqrt(4 * (1044 / 12) / Math.PI)), "smallest round 10.5 in");
  assert.ok(near(r.min_square_side_in, Math.sqrt(1044 / 10)), "smallest square 10.2 in");
});

test("A round liner gets the smallest allowance, 1/12", () => {
  const r = compute({ opening_width_in: 36, opening_height_in: 29, flue_shape: "round", flue_inside_dia_in: 12, chimney_height_ft: 20 });
  assert.equal(r.divisor, 12);
  assert.ok(near(r.required_area_sqin, 1044 / 12), "87 sq in");
  assert.ok(near(r.actual_area_sqin, Math.PI * 12 * 12 / 4), "round net area");
});

test("A narrow rectangle 2:1 or worse needs 1/8", () => {
  const r = compute({ opening_width_in: 36, opening_height_in: 29, flue_shape: "rectangular", flue_inside_a_in: 8, flue_inside_b_in: 16, chimney_height_ft: 20 });
  assert.ok(near(r.aspect_ratio, 2), "16/8 = 2:1");
  assert.equal(r.divisor, 8);
});

test("Guards: bad shape, non-positive opening", () => {
  assert.ok(compute({ opening_width_in: 36, opening_height_in: 29, flue_shape: "oval", chimney_height_ft: 20 }).error, "bad shape");
  assert.ok(compute({ opening_width_in: 0, opening_height_in: 29, flue_shape: "round", flue_inside_dia_in: 12, chimney_height_ft: 20 }).error, "zero opening");
});
