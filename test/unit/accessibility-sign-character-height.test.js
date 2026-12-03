// Visual sign character height: value-pin (calc-accessibility.js).
//
// computeSignCharacterHeight: 2010 ADA Table 703.5.5 reads the minimum visual-character height off the
//   baseline height above the floor and the horizontal viewing distance -- at 40-70 in, 5/8 in base
//   plus 1/8 in per foot of viewing distance past 72 in; at 70-120 in, 2 in base past 180 in; over
//   120 in, 3 in base past 252 in. The band boundaries are cliffs: the base jumps. Only the generic
//   sweeps drove it. The bands, the 1/8-in-per-foot rate, and the thresholds are authored here from
//   the standard, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSignCharacterHeight } from "../../calc-accessibility.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Baseline 60 in, viewing 120 in -> 1.125 in (0.625 base + 0.5 for distance)", () => {
  const r = computeSignCharacterHeight({ baseline_height_in: 60, viewing_distance_in: 120, provided_character_height_in: 0.625 });
  assert.equal(r.band, "40 to 70 in above the floor");
  assert.equal(r.base_height_in, 0.625);
  assert.ok(near(r.added_in, 0.5), "(120-72)/12 x 1/8 = 4 x 0.125");
  assert.ok(near(r.required_character_height_in, 1.125), "0.625 + 0.5");
  assert.ok(r.distance_governs && !r.ok, "0.625 provided is short of 1.125");
});

test("Below the threshold the base governs; the band boundary is a cliff", () => {
  const atBase = computeSignCharacterHeight({ baseline_height_in: 50, viewing_distance_in: 72, provided_character_height_in: 0.625 });
  assert.equal(atBase.excess_in, 0, "72 in is exactly the threshold");
  assert.ok(near(atBase.required_character_height_in, 0.625) && atBase.ok, "base only");
  const r = computeSignCharacterHeight({ baseline_height_in: 60, viewing_distance_in: 120, provided_character_height_in: 0.625 });
  assert.ok(near(r.next_band_required_in, 2), "next band base 2 in, distance under its 180 in threshold");
  assert.ok(near(r.cliff_multiple, 2 / 1.125), "the jump from 0.625 to 2 in base");
});

test("Over-120-in band uses a 3 in base past a 252 in threshold", () => {
  const r = computeSignCharacterHeight({ baseline_height_in: 130, viewing_distance_in: 252, provided_character_height_in: 3 });
  assert.equal(r.base_height_in, 3);
  assert.equal(r.threshold_in, 252);
  assert.ok(near(r.required_character_height_in, 3) && r.ok, "at the threshold, base only");
});

test("Guards: non-positive height/distance, baseline below the 40 in table floor", () => {
  assert.ok(computeSignCharacterHeight({ baseline_height_in: 0, viewing_distance_in: 100 }).error, "zero baseline refused");
  assert.ok(computeSignCharacterHeight({ baseline_height_in: 50, viewing_distance_in: 0 }).error, "zero distance refused");
  assert.ok(computeSignCharacterHeight({ baseline_height_in: 30, viewing_distance_in: 100 }).error, "below 40 in not on the table");
});
