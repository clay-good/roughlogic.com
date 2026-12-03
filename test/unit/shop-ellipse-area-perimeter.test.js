// Ellipse area and perimeter: value-pin (calc-shop.js).
//
// computeEllipseAreaPerimeter uses a = major/2, b = minor/2, area = pi a b (exact),
// perimeter = Ramanujan's pi[3(a+b) - sqrt((3a+b)(a+3b))], eccentricity = sqrt(1 - (b/a)^2)
// with a the larger semi-axis. Only the generic sweeps drove it. The area, Ramanujan
// perimeter, and eccentricity are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeEllipseAreaPerimeter } from "../../calc-shop.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Area = pi a b with a = major/2, b = minor/2", () => {
  const r = computeEllipseAreaPerimeter({ major_axis: 10, minor_axis: 6 });
  assert.ok(near(r.semi_major, 5), "a = 10/2 = 5");
  assert.ok(near(r.semi_minor, 3), "b = 6/2 = 3");
  assert.ok(near(r.area, Math.PI * 5 * 3), "pi x 5 x 3 = 47.12");
  assert.ok(near(r.area, 47.12388980384689));
});

test("Perimeter = Ramanujan pi[3(a+b) - sqrt((3a+b)(a+3b))]", () => {
  const r = computeEllipseAreaPerimeter({ major_axis: 10, minor_axis: 6 });
  const a = 5, b = 3;
  const expected = Math.PI * (3 * (a + b) - Math.sqrt((3 * a + b) * (a + 3 * b)));
  assert.ok(near(r.perimeter, expected), "Ramanujan approximation = 25.53");
  assert.ok(near(r.perimeter, 25.526986393758545));
});

test("Eccentricity = sqrt(1 - (b/a)^2) with a the larger semi-axis", () => {
  const r = computeEllipseAreaPerimeter({ major_axis: 10, minor_axis: 6 });
  assert.ok(near(r.eccentricity, Math.sqrt(1 - 9 / 25)), "sqrt(1 - (3/5)^2) = 0.8");
  assert.ok(near(r.eccentricity, 0.8));
});

test("Equal axes collapse to a circle (area pi r^2, perimeter 2 pi r, e 0)", () => {
  const r = computeEllipseAreaPerimeter({ major_axis: 8, minor_axis: 8 });
  assert.ok(near(r.area, Math.PI * 4 * 4), "a=b=4 -> pi r^2");
  assert.ok(near(r.perimeter, 2 * Math.PI * 4), "circle perimeter = 2 pi r");
  assert.ok(near(r.eccentricity, 0), "a circle has zero eccentricity");
});

test("Guards: non-positive axes are refused", () => {
  assert.ok(computeEllipseAreaPerimeter({ major_axis: 0, minor_axis: 6 }).error, "zero major refused");
  assert.ok(computeEllipseAreaPerimeter({ major_axis: 10, minor_axis: 0 }).error, "zero minor refused");
});
