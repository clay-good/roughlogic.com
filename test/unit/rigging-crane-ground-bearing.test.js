// Crane outrigger ground-bearing pressure and mat size: value-pin (calc-rigging.js).
//
// computeCraneGroundBearing: ground-bearing pressure = reaction / bearing_area; the area required to stay at
//   or under the allowable is reaction / allowable, and a square mat's side is its square root. Only the
//   generic sweeps drove it. The pressure, required-area, and mat-side formulas are authored here, not read
//   from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCraneGroundBearing } from "../../calc-rigging.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("50,000 lb on 16 ft^2, 4000 psf allowable -> 3125 psf, pass, 12.5 ft^2 / 3.54 ft mat", () => {
  const r = computeCraneGroundBearing({ reaction_lb: 50000, bearing_area_ft2: 16, allowable_psf: 4000 });
  assert.ok(near(r.gbp_psf, 50000 / 16), "pressure = reaction / area");
  assert.equal(r.gbp_psf, 3125);
  assert.equal(r.pass, true, "3125 under 4000 psf");
  assert.ok(near(r.required_ft2, 50000 / 4000), "required area = reaction / allowable");
  assert.equal(r.required_ft2, 12.5);
  assert.ok(near(r.mat_side_ft, Math.sqrt(12.5)), "square mat side = sqrt(required area)");
  assert.ok(near(r.mat_side_ft, 3.5355339059327378));
});

test("Too small a mat fails; the required area is what holds the pressure at the allowable", () => {
  const r = computeCraneGroundBearing({ reaction_lb: 50000, bearing_area_ft2: 10, allowable_psf: 4000 });
  assert.ok(near(r.gbp_psf, 5000), "50000/10 = 5000 psf");
  assert.equal(r.pass, false, "5000 over the 4000 allowable");
  // A mat at exactly the required area sits right at the allowable.
  const atReq = 50000 / r.required_ft2;
  assert.ok(near(atReq, 4000), "the required area yields exactly the allowable pressure");
});

test("Guards: non-positive reaction, area, allowable", () => {
  assert.ok(computeCraneGroundBearing({ reaction_lb: 0, bearing_area_ft2: 16, allowable_psf: 4000 }).error, "zero reaction refused");
  assert.ok(computeCraneGroundBearing({ reaction_lb: 50000, bearing_area_ft2: 0, allowable_psf: 4000 }).error, "zero area refused");
  assert.ok(computeCraneGroundBearing({ reaction_lb: 50000, bearing_area_ft2: 16, allowable_psf: 0 }).error, "zero allowable refused");
});
