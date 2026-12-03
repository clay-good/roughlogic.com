// Max air-bend thickness for a given press (inverse of press-brake-tonnage): value-pin.
//
// computePressBrakeMaxThickness inverts tons/ft = 575 (UTS/60) T^2 / V over length L:
//   total tons = 575 (UTS/60) T^2 L / V  ->  T = sqrt(tons V / (575 (UTS/60) L))
//   recommended die = 8 T
// Only the generic sweeps drove it. The inverse formula and the 575 constant are authored
// here, and the round-trip against computePressBrakeTonnage confirms it, not read from code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computePressBrakeMaxThickness, computePressBrakeTonnage } from "../../calc-shop.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("100 tons, V=0.5, L=4 ft, 60 ksi -> T = sqrt(100 x 0.5 / (575 x 1 x 4))", () => {
  const r = computePressBrakeMaxThickness({ available_tonnage_tons: 100, die_opening_in: 0.5, bend_length_ft: 4, uts_ksi: 60 });
  assert.ok(near(r.max_thickness_in, Math.sqrt(100 * 0.5 / (575 * (60 / 60) * 4))), "T = sqrt(tons V / (575 (UTS/60) L))");
  assert.ok(near(r.max_thickness_in, 0.14744195615489714));
  assert.ok(near(r.recommended_die_in, 8 * r.max_thickness_in), "recommended die = 8 T");
});

test("Round-trip: that thickness over 4 ft in the 0.5 in die needs the 100 tons", () => {
  const t = computePressBrakeMaxThickness({ available_tonnage_tons: 100, die_opening_in: 0.5, bend_length_ft: 4, uts_ksi: 60 }).max_thickness_in;
  const back = computePressBrakeTonnage({ thickness_in: t, bend_length_ft: 4, die_opening_in: 0.5, uts_ksi: 60 });
  assert.ok(near(back.total_tons, 100), "forward tonnage at that thickness = the available 100 tons");
});

test("More tonnage allows a thicker bend (sqrt law); stronger steel allows less", () => {
  const base = computePressBrakeMaxThickness({ available_tonnage_tons: 100, die_opening_in: 0.5, bend_length_ft: 4, uts_ksi: 60 });
  const quad = computePressBrakeMaxThickness({ available_tonnage_tons: 400, die_opening_in: 0.5, bend_length_ft: 4, uts_ksi: 60 });
  assert.ok(near(quad.max_thickness_in, 2 * base.max_thickness_in), "4x tonnage -> 2x thickness");
  const strong = computePressBrakeMaxThickness({ available_tonnage_tons: 100, die_opening_in: 0.5, bend_length_ft: 4, uts_ksi: 120 });
  assert.ok(strong.max_thickness_in < base.max_thickness_in, "2x UTS -> thinner max bend");
});

test("Guards: non-positive tonnage, die, length, and UTS are refused", () => {
  assert.ok(computePressBrakeMaxThickness({ available_tonnage_tons: 0, die_opening_in: 0.5, bend_length_ft: 4 }).error, "zero tonnage refused");
  assert.ok(computePressBrakeMaxThickness({ available_tonnage_tons: 100, die_opening_in: 0, bend_length_ft: 4 }).error, "zero die refused");
  assert.ok(computePressBrakeMaxThickness({ available_tonnage_tons: 100, die_opening_in: 0.5, bend_length_ft: 0 }).error, "zero length refused");
  assert.ok(computePressBrakeMaxThickness({ available_tonnage_tons: 100, die_opening_in: 0.5, bend_length_ft: 4, uts_ksi: 0 }).error, "zero UTS refused");
});
