// Scaffold mudsill bearing pressure (OSHA 1926.451(c)(2) setup): value-pin
// (calc-construction.js).
//
// computeScaffoldMudsillBearing is the bearing-pressure identity: mudsill area =
// width*length/144 (ft^2), bearing = leg load / area, the required area =
// leg load / allowable soil bearing, and the required sill length =
// required area * 144 / width; it passes where bearing <= allowable. Only the
// generic bounds sweeps drove it; no test pinned the values. These relations are
// the bearing identity, not read from the calculator.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeScaffoldMudsillBearing } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Area = w*l/144, bearing = load/area, required area = load/allowable", () => {
  // leg 4000 lb, 9.25 x 24 in mudsill, 2000 psf allowable.
  const r = computeScaffoldMudsillBearing({ leg_load_lb: 4000, plank_width_in: 9.25, plank_length_in: 24, allowable_psf: 2000 });
  assert.ok(near(r.mudsill_area_ft2, 9.25 * 24 / 144), "area = 1.5417 ft^2");
  assert.ok(near(r.bearing_psf, 4000 / (9.25 * 24 / 144)), "bearing = 2594.6 psf");
  assert.ok(near(r.required_area_ft2, 4000 / 2000), "required area = 2.0 ft^2");
  assert.ok(near(r.required_length_in, (4000 / 2000) * 144 / 9.25), "required length = 31.14 in");
  assert.equal(r.pass, false, "2595 psf > 2000 psf allowable -> OVER");
});

test("Round-trip: a sill at the required length bears exactly at the allowable", () => {
  const r = computeScaffoldMudsillBearing({ leg_load_lb: 4000, plank_width_in: 9.25, plank_length_in: 24, allowable_psf: 2000 });
  // Build a sill at exactly the required length and re-check.
  const sized = computeScaffoldMudsillBearing({ leg_load_lb: 4000, plank_width_in: 9.25, plank_length_in: r.required_length_in, allowable_psf: 2000 });
  assert.ok(near(sized.bearing_psf, 2000), "bearing lands on the allowable");
  assert.equal(sized.pass, true, "exactly at the allowable passes");
});

test("Bearing is inversely proportional to area", () => {
  const base = computeScaffoldMudsillBearing({ leg_load_lb: 4000, plank_width_in: 9.25, plank_length_in: 24, allowable_psf: 2000 });
  const dbl = computeScaffoldMudsillBearing({ leg_load_lb: 4000, plank_width_in: 9.25, plank_length_in: 48, allowable_psf: 2000 });
  assert.ok(near(dbl.mudsill_area_ft2, 2 * base.mudsill_area_ft2), "doubling length doubles area");
  assert.ok(near(dbl.bearing_psf, base.bearing_psf / 2), "and halves the bearing pressure");
});

test("The required length scales with load and inversely with allowable", () => {
  const base = computeScaffoldMudsillBearing({ leg_load_lb: 4000, plank_width_in: 9.25, plank_length_in: 24, allowable_psf: 2000 });
  const heavier = computeScaffoldMudsillBearing({ leg_load_lb: 8000, plank_width_in: 9.25, plank_length_in: 24, allowable_psf: 2000 });
  assert.ok(near(heavier.required_length_in, 2 * base.required_length_in), "doubling load doubles required length");
  const stiffer = computeScaffoldMudsillBearing({ leg_load_lb: 4000, plank_width_in: 9.25, plank_length_in: 24, allowable_psf: 4000 });
  assert.ok(near(stiffer.required_length_in, base.required_length_in / 2), "doubling allowable halves required length");
});

test("Non-positive inputs are refused", () => {
  assert.ok(computeScaffoldMudsillBearing({ leg_load_lb: 0, plank_width_in: 9.25, plank_length_in: 24, allowable_psf: 2000 }).error, "zero load refused");
  assert.ok(computeScaffoldMudsillBearing({ leg_load_lb: 4000, plank_width_in: 0, plank_length_in: 24, allowable_psf: 2000 }).error, "zero width refused");
  assert.ok(computeScaffoldMudsillBearing({ leg_load_lb: 4000, plank_width_in: 9.25, plank_length_in: 24, allowable_psf: 0 }).error, "zero allowable refused");
});
