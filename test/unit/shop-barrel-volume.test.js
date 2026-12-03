// Barrel / cask volume: value-pin (calc-shop.js).
//
// computeBarrelVolume gives two standard closed forms from the bung (middle) diameter D,
// head (end) diameter d, and length L:
//   parabolic staves (exact for a parabola): V = (pi L/15)(2 D^2 + D d + 3/4 d^2)
//   spheroidal staves (prolate-spheroid frustum): V = (pi L/12)(2 D^2 + d^2)
// Both collapse to the straight cylinder pi (D/2)^2 L when D = d. gal = in^3/231.
// Only the generic sweeps drove it. The two formulas are authored here from geometry.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeBarrelVolume } from "../../calc-shop.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Parabolic staves V = (pi L/15)(2 D^2 + D d + 3/4 d^2)", () => {
  const r = computeBarrelVolume({ bung_diameter_in: 27, head_diameter_in: 24, length_in: 36 });
  assert.ok(near(r.parabolic_in3, Math.PI * 36 / 15 * (2 * 27 ** 2 + 27 * 24 + 0.75 * 24 ** 2)), "parabolic = 19,136 in^3");
  assert.ok(near(r.parabolic_in3, 19136.069171546147));
  assert.ok(near(r.parabolic_gal, r.parabolic_in3 / 231), "gal = in^3/231 = 82.84");
  assert.ok(near(r.parabolic_gal, 82.84012628374956));
});

test("Spheroidal staves V = (pi L/12)(2 D^2 + d^2)", () => {
  const r = computeBarrelVolume({ bung_diameter_in: 27, head_diameter_in: 24, length_in: 36 });
  assert.ok(near(r.circular_gal, Math.PI * 36 / 12 * (2 * 27 ** 2 + 24 ** 2) / 231), "spheroidal = 82.99 gal");
  assert.ok(near(r.circular_gal, 82.98700594028104));
  assert.ok(r.circular_gal > r.parabolic_gal, "the two forms bracket the true volume");
});

test("Both forms collapse to the straight cylinder when D = d", () => {
  const r = computeBarrelVolume({ bung_diameter_in: 20, head_diameter_in: 20, length_in: 30 });
  const cyl = Math.PI * 10 * 10 * 30;
  assert.ok(near(r.parabolic_in3, cyl), "parabolic -> pi R^2 L at D=d");
  assert.ok(near(r.circular_gal, cyl / 231), "spheroidal -> cylinder too");
});

test("Guards: non-positive dims and head > bung are refused", () => {
  assert.ok(computeBarrelVolume({ bung_diameter_in: 0, head_diameter_in: 24, length_in: 36 }).error, "zero bung refused");
  assert.ok(computeBarrelVolume({ bung_diameter_in: 24, head_diameter_in: 27, length_in: 36 }).error, "head > bung refused");
  assert.ok(computeBarrelVolume({ bung_diameter_in: 27, head_diameter_in: 24, length_in: 0 }).error, "zero length refused");
});
