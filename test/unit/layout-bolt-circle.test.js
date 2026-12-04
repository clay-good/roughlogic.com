// Bolt circle layout: value-pin (calc-layout.js).
//
// computeBoltCircle: radius = D/2, spacing = 360/N, hole i at (cx + R cos a, cy + R sin a) with
//   a = start + i*spacing; adjacent chord = 2 R sin(180/N). Only the generic sweeps drove it. Values
//   authored from circle-of-holes geometry, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeBoltCircle as compute } from "../../calc-layout.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("10 in circle, 4 holes from 0 deg: radius 5, 90 deg spacing, holes on the axes", () => {
  const r = compute({ bolt_circle_dia_in: 10, num_holes: 4, start_angle_deg: 0 });
  assert.ok(near(r.radius_in, 5), "D/2");
  assert.ok(near(r.angular_spacing_deg, 90), "360/N");
  assert.ok(near(r.chord_in, 2 * 5 * Math.sin(Math.PI / 4)), "chord = 2 R sin(180/N)");
  assert.ok(near(r.holes[0].x_in, 5) && near(r.holes[0].y_in, 0), "hole 1 at (5,0)");
  assert.ok(near(r.holes[1].y_in, 5), "hole 2 at (0,5)");
  assert.ok(near(r.holes[2].x_in, -5), "hole 3 at (-5,0)");
});

test("A single hole has no chord", () => {
  const r = compute({ bolt_circle_dia_in: 10, num_holes: 1 });
  assert.equal(r.chord_in, null);
});

test("Guards: non-integer/zero holes, non-positive diameter", () => {
  assert.ok(compute({ bolt_circle_dia_in: 10, num_holes: 2.5 }).error, "non-integer");
  assert.ok(compute({ bolt_circle_dia_in: 10, num_holes: 0 }).error, "zero holes");
  assert.ok(compute({ bolt_circle_dia_in: 0, num_holes: 4 }).error, "zero diameter");
});
