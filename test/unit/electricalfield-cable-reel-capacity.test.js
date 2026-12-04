// Cable reel capacity: value-pin (calc-electricalfield.js).
//
// computeCableReelCapacity: length = fill * pi (flange^2 - drum^2) * traverse / (48 cable_od^2). Only the
//   generic sweeps drove it. Values authored from the winding-annulus volume relation, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCableReelCapacity as compute } from "../../calc-electricalfield.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("30 in flange, 12 in drum, 18 in traverse, 1 in cable, 0.9 fill -> 801.6 ft", () => {
  const r = compute({ flange_dia_in: 30, drum_dia_in: 12, traverse_width_in: 18, cable_od_in: 1, fill_factor: 0.9 });
  assert.ok(near(r.length_ft, 0.9 * Math.PI * (900 - 144) * 18 / (48 * 1 * 1)), "annulus winding length");
});

test("Length falls as the square of the cable OD", () => {
  const a = compute({ flange_dia_in: 30, drum_dia_in: 12, traverse_width_in: 18, cable_od_in: 1, fill_factor: 0.9 });
  const b = compute({ flange_dia_in: 30, drum_dia_in: 12, traverse_width_in: 18, cable_od_in: 2, fill_factor: 0.9 });
  assert.ok(near(b.length_ft, a.length_ft / 4), "double OD -> quarter length");
});

test("Guards: flange not above drum, fill over 1, non-positive dims", () => {
  assert.ok(compute({ flange_dia_in: 12, drum_dia_in: 12, traverse_width_in: 18, cable_od_in: 1 }).error, "no annulus");
  assert.ok(compute({ flange_dia_in: 30, drum_dia_in: 12, traverse_width_in: 18, cable_od_in: 1, fill_factor: 1.5 }).error, "fill > 1");
  assert.ok(compute({ flange_dia_in: 30, drum_dia_in: 12, traverse_width_in: 0, cable_od_in: 1 }).error, "zero traverse");
});
