// Regular-polygon geometry: value-pin (calc-shop.js).
//
// computeRegularPolygon is standard plane geometry for an n-sided regular polygon of
// side s:
//   interior angle = (n-2)180/n ; apothem a = s/(2 tan(pi/n))
//   circumradius  R = s/(2 sin(pi/n)) ; across-flats = 2a ; across-corners = 2R
//   perimeter = n s ; area = n s^2 / (4 tan(pi/n)) = (1/2)(perimeter)(apothem)
// Only the generic sweeps drove it. The formulas and the hexagon identities (area 6 sqrt3,
// across-flats s sqrt3) are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeRegularPolygon } from "../../calc-shop.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Hexagon s=2: the closed-form identities", () => {
  const r = computeRegularPolygon({ num_sides: 6, side_length: 2 });
  assert.equal(r.interior_angle_deg, 120, "(6-2)180/6 = 120 deg");
  // Area of a regular hexagon of side s is (3 sqrt3 / 2) s^2 = 6 sqrt3 at s = 2.
  assert.ok(near(r.area, 6 * Math.sqrt(3)), "area = 6 sqrt3 = 10.3923");
  assert.ok(near(r.area, 10.392304845413264));
  // Across-flats of a hexagon is s sqrt3; apothem is half that.
  assert.ok(near(r.across_flats, 2 * Math.sqrt(3)), "across-flats = s sqrt3");
  assert.ok(near(r.apothem, Math.sqrt(3)), "apothem = s sqrt3 / 2");
  // Circumradius of a hexagon equals the side; across-corners = 2s.
  assert.ok(near(r.circumradius, 2), "circumradius = s for a hexagon");
  assert.ok(near(r.across_corners, 4), "across-corners = 2s");
  assert.equal(r.perimeter, 12, "n s = 12");
});

test("Area = (1/2)(perimeter)(apothem) for a pentagon", () => {
  const r = computeRegularPolygon({ num_sides: 5, side_length: 3 });
  assert.ok(near(r.area, 0.5 * r.perimeter * r.apothem), "area = half perimeter times apothem");
  assert.ok(near(r.interior_angle_deg, 108), "(5-2)180/5 = 108 deg");
  assert.ok(near(r.apothem, 3 / (2 * Math.tan(Math.PI / 5))), "a = s/(2 tan(pi/5))");
  assert.ok(near(r.circumradius, 3 / (2 * Math.sin(Math.PI / 5))), "R = s/(2 sin(pi/5))");
});

test("Guards: fewer than 3 sides, non-integer sides, and non-positive side are refused", () => {
  assert.ok(computeRegularPolygon({ num_sides: 2, side_length: 1 }).error, "2 sides refused");
  assert.ok(computeRegularPolygon({ num_sides: 5.5, side_length: 1 }).error, "non-integer sides refused");
  assert.ok(computeRegularPolygon({ num_sides: 6, side_length: 0 }).error, "zero side refused");
});
