// Staggered-hole net width (AISC 360 B4.3b): value-pin (calc-steel.js).
//
// computeStaggeredNetWidth: for a chain on a diagonal/zigzag line, deduct every hole and add s^2/(4g) per gage
//   space crossed; the smallest net width across all chains governs. Hole = bolt dia + allowance (default 1/8
//   in), not the bolt. Only the generic sweeps drove it. The rule is authored here from AISC, not read from
//   the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeStaggeredNetWidth as compute } from "../../calc-steel.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("10x0.5 in plate, 3/4 in bolts, 2-hole straight vs 3-hole zigzag (g 3, s 2, 2 spaces) -> zigzag governs 8.042 in", () => {
  const r = compute({ plate_width_in: 10, thickness_in: 0.5, bolt_dia_in: 0.75, hole_allowance_in: 0.125, gage_in: 3, pitch_in: 2, holes_straight: 2, holes_zigzag: 3, gage_spaces_zigzag: 2 });
  assert.ok(near(r.hole_dia_in, 0.75 + 0.125), "hole = bolt + allowance = 0.875 in");
  assert.ok(near(r.net_width_straight_in, 10 - 2 * 0.875), "W - nS x hole = 8.25 in");
  assert.ok(near(r.stagger_credit_in, 2 * (2 * 2) / (4 * 3)), "k s^2/(4g) = 0.667 in");
  assert.ok(near(r.net_width_zigzag_in, 10 - 3 * 0.875 + 2 * 4 / 12), "W - nZ x hole + credit = 8.042 in");
  assert.equal(r.zigzag_governs, true, "8.042 < 8.25");
  assert.ok(near(r.net_width_in, 8.041666666666666), "governing net width");
  assert.ok(near(r.net_area_in2, 8.041666666666666 * 0.5), "An = net width x t");
  assert.ok(near(r.efficiency, (8.041666666666666 * 0.5) / (10 * 0.5)), "80.4% of gross");
});

test("A large pitch makes the stagger credit swamp the extra hole, so the straight chain governs", () => {
  const r = compute({ plate_width_in: 10, thickness_in: 0.5, bolt_dia_in: 0.75, gage_in: 3, pitch_in: 6, holes_straight: 2, holes_zigzag: 3, gage_spaces_zigzag: 2 });
  assert.equal(r.zigzag_governs, false, "wide pitch -> straight chain controls");
  assert.ok(near(r.net_width_in, 10 - 2 * 0.875), "back to the 2-hole straight line");
});

test("Guards: zigzag crossing fewer holes than straight, too many gage spaces", () => {
  assert.ok(compute({ plate_width_in: 10, thickness_in: 0.5, bolt_dia_in: 0.75, gage_in: 3, pitch_in: 2, holes_straight: 3, holes_zigzag: 2, gage_spaces_zigzag: 1 }).error, "zigzag < straight refused");
  assert.ok(compute({ plate_width_in: 10, thickness_in: 0.5, bolt_dia_in: 0.75, gage_in: 3, pitch_in: 2, holes_straight: 2, holes_zigzag: 3, gage_spaces_zigzag: 3 }).error, "k > nZ-1 refused");
});
