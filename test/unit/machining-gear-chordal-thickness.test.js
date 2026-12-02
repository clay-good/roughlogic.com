// Gear-tooth chordal thickness (caliper inspection): value-pin (calc-machining.js).
//
// computeGearChordalThickness gives the gear-tooth-caliper dimensions for a
// standard 20-degree full-depth involute spur gear: chordal tooth thickness
// tc = (N/Pd)*sin(90deg/N), arc thickness pi/(2*Pd), and chordal addendum
// ac = 1/Pd + (N/(2*Pd))*(1-cos(90deg/N)). Only the generic bounds sweeps drove
// it; no test pinned the values. They are the standard inspection formulas, not
// read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeGearChordalThickness } from "../../calc-machining.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const base = { diametral_pitch: 10, teeth: 40 };
const half = (N) => (Math.PI / 2) / N;

test("Chordal tooth thickness tc = (N/Pd)*sin(90deg/N), just under the arc thickness", () => {
  const r = computeGearChordalThickness(base);
  assert.ok(near(r.chordal_thickness_in, (40 / 10) * Math.sin(half(40))), "tc formula");
  assert.ok(Math.abs(r.chordal_thickness_in - 0.157036) < 1e-5, `~0.15704 in, got ${r.chordal_thickness_in}`);
  assert.ok(near(r.arc_thickness_in, Math.PI / (2 * 10)), "arc = pi/(2 Pd)");
  assert.ok(r.chordal_thickness_in < r.arc_thickness_in, "the chord is shorter than the arc");
});

test("Chordal addendum ac = 1/Pd + (N/(2Pd))(1-cos(90deg/N)), a hair above the addendum", () => {
  const r = computeGearChordalThickness(base);
  assert.ok(near(r.chordal_addendum_in, 1 / 10 + (40 / (2 * 10)) * (1 - Math.cos(half(40)))), "ac formula");
  assert.ok(Math.abs(r.chordal_addendum_in - 0.101543) < 1e-5, `~0.10154 in, got ${r.chordal_addendum_in}`);
  assert.ok(r.chordal_addendum_in > 1 / 10, "ac sits above the 1/Pd addendum");
});

test("As the tooth count rises the chord approaches the arc", () => {
  const coarse = computeGearChordalThickness({ diametral_pitch: 10, teeth: 18 });
  const fine = computeGearChordalThickness({ diametral_pitch: 10, teeth: 200 });
  const gap = (r) => r.arc_thickness_in - r.chordal_thickness_in;
  assert.ok(gap(fine) < gap(coarse), "more teeth -> smaller chord/arc gap");
});

test("Invalid inputs are refused", () => {
  assert.ok(computeGearChordalThickness({ diametral_pitch: 0, teeth: 40 }).error, "Pd <= 0");
  assert.ok(computeGearChordalThickness({ diametral_pitch: 10, teeth: 2 }).error, "fewer than 3 teeth");
  assert.ok(computeGearChordalThickness({ diametral_pitch: 10, teeth: 40.5 }).error, "non-integer teeth");
});
