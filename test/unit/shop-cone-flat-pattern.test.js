// Radial-line cone flat-pattern development: value-pin (calc-shop.js).
//
// computeConeFlatPattern is sheet-metal radial-line development of a right cone:
//   slant height L = sqrt(r^2 + h^2) ; pattern sector radius = L
//   sweep angle = 360 x r / L   (so the sector arc equals the base circumference)
// Only the generic sweeps drove it. The formulas and the 3-4-5 anchor are authored here,
// not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeConeFlatPattern } from "../../calc-shop.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("r=6, h=8 -> slant 10 (a 6-8-10 triangle), sweep 216 deg", () => {
  const r = computeConeFlatPattern({ base_radius_in: 6, height_in: 8 });
  assert.ok(near(r.slant_L_in, Math.sqrt(6 * 6 + 8 * 8)), "L = sqrt(r^2 + h^2)");
  assert.ok(near(r.slant_L_in, 10), "6-8-10 -> slant 10 in");
  assert.ok(near(r.pattern_radius_in, 10), "pattern sector radius = slant height");
  assert.ok(near(r.sweep_deg, 360 * 6 / 10), "sweep = 360 r / L");
  assert.ok(near(r.sweep_deg, 216));
});

test("The sector arc length equals the base circumference", () => {
  const r = computeConeFlatPattern({ base_radius_in: 6, height_in: 8 });
  // arc = sweep(rad) x L ; base circumference = 2 pi r. These must match by construction.
  const arc = (r.sweep_deg * Math.PI / 180) * r.slant_L_in;
  assert.ok(near(arc, 2 * Math.PI * 6), "arc of the flat pattern = 2 pi r of the base");
});

test("A taller cone opens to a narrower sector", () => {
  const squat = computeConeFlatPattern({ base_radius_in: 6, height_in: 2 });
  const tall = computeConeFlatPattern({ base_radius_in: 6, height_in: 20 });
  assert.ok(tall.slant_L_in > squat.slant_L_in, "more height -> longer slant");
  assert.ok(tall.sweep_deg < squat.sweep_deg, "and a narrower sweep (360 r / L shrinks)");
});

test("Guards: non-positive radius and height are refused", () => {
  assert.ok(computeConeFlatPattern({ base_radius_in: 0, height_in: 8 }).error, "zero radius refused");
  assert.ok(computeConeFlatPattern({ base_radius_in: 6, height_in: 0 }).error, "zero height refused");
});
