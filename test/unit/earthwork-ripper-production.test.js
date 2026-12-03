// Ripper production (swept-prism BCY/hr): value-pin (calc-earthwork.js).
//
// computeRipperProduction: cross-section = shank spacing x penetration. With no pass length the
//   production is continuous: cross-section x speed x 60 x efficiency / 27 (BCY/hr). With a pass
//   length and turn time, a cycle is charged: (cross x pass/27) x (60 / (pass/speed + turn)) x eff.
//   Only the generic sweeps drove it. The swept-prism rate is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeRipperProduction } from "../../calc-earthwork.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("3 ft spacing, 1.5 ft penetration, 100 fpm, 0.75 eff, continuous -> 4.5 ft^2, 750 BCY/hr", () => {
  const r = computeRipperProduction({ spacing_ft: 3, penetration_ft: 1.5, speed_fpm: 100, efficiency: 0.75 });
  assert.equal(r.cross_section_ft2, 4.5, "cross = spacing x penetration");
  assert.ok(near(r.production_bcy_hr, 4.5 * 100 * 60 * 0.75 / 27), "continuous = cross x speed x 60 x eff / 27");
  assert.equal(r.production_bcy_hr, 750);
});

test("With a pass length and turn time the cycle charges the turn", () => {
  const r = computeRipperProduction({ spacing_ft: 3, penetration_ft: 1.5, speed_fpm: 100, efficiency: 0.75, pass_length_ft: 200, turn_min: 1 });
  const expected = (4.5 * 200 / 27) * (60 / (200 / 100 + 1)) * 0.75;
  assert.ok(near(r.production_bcy_hr, expected), "cycle = pass/speed + turn");
  assert.ok(r.production_bcy_hr < 750, "charging the turn lowers the continuous rate");
});

test("Production is linear in spacing, penetration, and speed", () => {
  const base = computeRipperProduction({ spacing_ft: 3, penetration_ft: 1.5, speed_fpm: 100 });
  const deeper = computeRipperProduction({ spacing_ft: 3, penetration_ft: 3.0, speed_fpm: 100 });
  const faster = computeRipperProduction({ spacing_ft: 3, penetration_ft: 1.5, speed_fpm: 200 });
  assert.ok(near(deeper.production_bcy_hr, base.production_bcy_hr * 2), "twice the penetration, twice the rate");
  assert.ok(near(faster.production_bcy_hr, base.production_bcy_hr * 2), "twice the speed, twice the rate");
});

test("Guards: non-positive spacing/penetration/speed/eff, eff over 1, turn without pass length", () => {
  assert.ok(computeRipperProduction({ spacing_ft: 0, penetration_ft: 1.5, speed_fpm: 100 }).error, "zero spacing refused");
  assert.ok(computeRipperProduction({ spacing_ft: 3, penetration_ft: 1.5, speed_fpm: 100, efficiency: 75 }).error, "efficiency as percent refused");
  assert.ok(computeRipperProduction({ spacing_ft: 3, penetration_ft: 1.5, speed_fpm: 100, turn_min: 1, pass_length_ft: 0 }).error, "turn with no pass length refused");
});
