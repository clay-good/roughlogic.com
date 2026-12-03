// Press-brake air-bend tonnage: value-pin (calc-shop.js).
//
// computePressBrakeTonnage is the published air-bend formula:
//   tons/ft = 575 x (UTS/60) x T^2 / V      (575 is the mild-steel 60 ksi constant)
//   total = tons/ft x bend length (ft)
//   recommended die = 8 x T ; minimum flange = 0.7 x V
// Only the generic sweeps drove it. The 575 constant, the UTS/60 scaling, the T^2/V,
// and the die advisories are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computePressBrakeTonnage } from "../../calc-shop.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("tons/ft = 575 x (UTS/60) x T^2 / V", () => {
  const r = computePressBrakeTonnage({ thickness_in: 0.125, bend_length_ft: 4, die_opening_in: 1, uts_ksi: 60 });
  assert.ok(near(r.tons_per_ft, 575 * (60 / 60) * 0.125 ** 2 / 1), "575 x 1 x 0.015625 / 1 = 8.984 tons/ft");
  assert.ok(near(r.tons_per_ft, 8.984375));
});

test("Total = tons/ft x bend length", () => {
  const r = computePressBrakeTonnage({ thickness_in: 0.125, bend_length_ft: 4, die_opening_in: 1, uts_ksi: 60 });
  assert.ok(near(r.total_tons, 8.984375 * 4), "8.984 x 4 ft = 35.94 tons");
  assert.ok(near(r.total_tons, 35.9375));
});

test("Tonnage scales with the SQUARE of thickness and linearly with strength", () => {
  const base = computePressBrakeTonnage({ thickness_in: 0.125, bend_length_ft: 4, die_opening_in: 1, uts_ksi: 60 });
  const thick = computePressBrakeTonnage({ thickness_in: 0.25, bend_length_ft: 4, die_opening_in: 1, uts_ksi: 60 });
  assert.ok(near(thick.tons_per_ft, 4 * base.tons_per_ft), "2x thickness -> 4x tonnage");
  const strong = computePressBrakeTonnage({ thickness_in: 0.125, bend_length_ft: 4, die_opening_in: 1, uts_ksi: 120 });
  assert.ok(near(strong.tons_per_ft, 2 * base.tons_per_ft), "2x UTS -> 2x tonnage");
});

test("Die advisories: recommended die = 8 T, minimum flange = 0.7 V", () => {
  const r = computePressBrakeTonnage({ thickness_in: 0.125, bend_length_ft: 4, die_opening_in: 1, uts_ksi: 60 });
  assert.ok(near(r.recommended_die_in, 8 * 0.125), "8 x 0.125 = 1.0 in die");
  assert.ok(near(r.min_flange_in, 0.7 * 1), "0.7 x V = 0.7 in flange");
});

test("Guards: non-positive thickness, length, die, and strength are refused", () => {
  assert.ok(computePressBrakeTonnage({ thickness_in: 0, bend_length_ft: 4, die_opening_in: 1 }).error, "zero thickness refused");
  assert.ok(computePressBrakeTonnage({ thickness_in: 0.125, bend_length_ft: 0, die_opening_in: 1 }).error, "zero length refused");
  assert.ok(computePressBrakeTonnage({ thickness_in: 0.125, bend_length_ft: 4, die_opening_in: 0 }).error, "zero die refused");
  assert.ok(computePressBrakeTonnage({ thickness_in: 0.125, bend_length_ft: 4, die_opening_in: 1, uts_ksi: 0 }).error, "zero UTS refused");
});
