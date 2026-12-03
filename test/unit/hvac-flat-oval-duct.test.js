// Flat-oval duct equivalent round diameter (ASHRAE Fundamentals, Duct Design): value-pin (calc-hvac.js).
//
// computeFlatOvalDuct for major a, minor b: cross-sectional area A = (π/4)b² + b(a - b)
//   (two semicircular ends plus the rectangular middle); perimeter P = πb + 2(a - b);
//   equivalent round diameter De = 1.55 · A^0.625 / P^0.25 (ASHRAE eq. for a flat-oval duct).
// Only the generic sweeps drove it. The area, perimeter, and De formula are authored here from the
// standard, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeFlatOvalDuct } from "../../calc-hvac.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("20 x 10 in flat-oval: A = 178.54 in^2, P = 51.42 in, De = 14.787 in", () => {
  const r = computeFlatOvalDuct({ major_axis_in: 20, minor_axis_in: 10 });
  const a = 20, b = 10;
  const area = (Math.PI / 4) * b * b + b * (a - b);
  const perimeter = Math.PI * b + 2 * (a - b);
  const De = 1.55 * Math.pow(area, 0.625) / Math.pow(perimeter, 0.25);
  assert.ok(near(r.area_in2, area), "A = (pi/4)b^2 + b(a-b)");
  assert.ok(near(r.area_in2, 178.53981633974485));
  assert.ok(near(r.perimeter_in, perimeter), "P = pi*b + 2(a-b)");
  assert.ok(near(r.perimeter_in, 51.41592653589793));
  assert.ok(near(r.equivalent_diameter_in, De), "De = 1.55 A^0.625 / P^0.25");
  assert.ok(near(r.equivalent_diameter_in, 14.787396191881761));
  assert.ok(near(r.aspect_ratio, 2), "aspect = major / minor");
});

test("A flat-oval with equal major and minor is a circle (A = pi r^2, De = diameter)", () => {
  const r = computeFlatOvalDuct({ major_axis_in: 10, minor_axis_in: 10 });
  assert.ok(near(r.area_in2, (Math.PI / 4) * 100), "the rectangular middle vanishes");
  assert.ok(near(r.aspect_ratio, 1));
  // 1.55 x (pi/4 x 100)^0.625 / (pi x 10)^0.25 -- the ASHRAE De of a 10 in round
  assert.ok(near(r.equivalent_diameter_in, 1.55 * Math.pow((Math.PI / 4) * 100, 0.625) / Math.pow(Math.PI * 10, 0.25)));
});

test("A flatter duct (same area, higher aspect) has a smaller equivalent round diameter", () => {
  const square = computeFlatOvalDuct({ major_axis_in: 14, minor_axis_in: 12 });
  const flat = computeFlatOvalDuct({ major_axis_in: 24, minor_axis_in: 6 });
  assert.ok(flat.aspect_ratio > square.aspect_ratio, "24x6 is flatter than 14x12");
  assert.ok(flat.equivalent_diameter_in < square.equivalent_diameter_in, "flattening lowers De for the same class of duct");
});

test("Guards: minor must not exceed major, and dimensions must be positive", () => {
  assert.ok(computeFlatOvalDuct({ major_axis_in: 10, minor_axis_in: 20 }).error, "minor > major refused");
  assert.ok(computeFlatOvalDuct({ major_axis_in: 0, minor_axis_in: 10 }).error, "zero major refused");
  assert.ok(computeFlatOvalDuct({ major_axis_in: 20, minor_axis_in: 0 }).error, "zero minor refused");
});
