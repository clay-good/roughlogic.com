// Sprocket pitch / outside diameter: value-pin (calc-shop.js).
//
// computeSprocketPitchDiameter is ANSI B29.1 geometry:
//   pitch diameter  PD = p / sin(180 deg / N)
//   max outside dia OD = p (0.6 + cot(180 deg / N))
// for chain pitch p and tooth count N. Only the generic sweeps drove it. The two formulas
// and the #40 (p = 0.5 in) 17-tooth chart anchor are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSprocketPitchDiameter } from "../../calc-shop.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("#40 chain (p=0.5 in), N=17 -> PD = 0.5/sin(pi/17), OD = 0.5(0.6 + cot)", () => {
  const r = computeSprocketPitchDiameter({ chain_pitch_in: 0.5, tooth_count_n: 17 });
  assert.ok(near(r.pitch_diameter_in, 0.5 / Math.sin(Math.PI / 17)), "p / sin(180/N)");
  assert.ok(near(r.pitch_diameter_in, 2.721095575875903), "ANSI #40 17T pitch dia ~ 2.7211 in");
  assert.ok(near(r.outside_diameter_in, 0.5 * (0.6 + 1 / Math.tan(Math.PI / 17))), "p(0.6 + cot(180/N))");
  assert.ok(near(r.outside_diameter_in, 2.974763752754888), "OD ~ 2.9748 in");
});

test("The 0.6 in the OD is a real term, not 1.0", () => {
  // OD - PD-like cot term = 0.6 p exactly; a mutated 1.0 would shift OD by 0.2 in here.
  const r = computeSprocketPitchDiameter({ chain_pitch_in: 0.5, tooth_count_n: 17 });
  const cotTerm = 0.5 * (1 / Math.tan(Math.PI / 17));
  assert.ok(near(r.outside_diameter_in - cotTerm, 0.6 * 0.5), "OD minus cot term = 0.6 p = 0.3");
});

test("Pitch diameter grows with pitch and with tooth count", () => {
  const base = computeSprocketPitchDiameter({ chain_pitch_in: 0.5, tooth_count_n: 17 });
  const biggerPitch = computeSprocketPitchDiameter({ chain_pitch_in: 0.625, tooth_count_n: 17 });
  const moreTeeth = computeSprocketPitchDiameter({ chain_pitch_in: 0.5, tooth_count_n: 34 });
  assert.ok(biggerPitch.pitch_diameter_in > base.pitch_diameter_in, "more pitch -> larger PD");
  assert.ok(moreTeeth.pitch_diameter_in > base.pitch_diameter_in, "more teeth -> larger PD");
  // PD is exactly proportional to pitch for a fixed N.
  assert.ok(near(biggerPitch.pitch_diameter_in, base.pitch_diameter_in * 0.625 / 0.5), "PD linear in pitch");
});

test("Guards: non-positive pitch and fewer than 3 teeth are refused", () => {
  assert.ok(computeSprocketPitchDiameter({ chain_pitch_in: 0, tooth_count_n: 17 }).error, "zero pitch refused");
  assert.ok(computeSprocketPitchDiameter({ chain_pitch_in: 0.5, tooth_count_n: 2 }).error, "2 teeth refused");
  assert.ok(computeSprocketPitchDiameter({ chain_pitch_in: 0.5, tooth_count_n: 17.5 }).error, "non-integer teeth refused");
});
