// Roller-chain length and corrected center distance: value-pin (calc-shop.js).
//
// computeRollerChainLength is the ANSI B29.1 relation:
//   L = 2(C/p) + (N1 + N2)/2 + ((N2 - N1)/(2 pi))^2 / (C/p)   (pitches)
// rounded UP to an EVEN count (an odd count needs a weaker offset link), then the center
// distance is back-solved so the sag is right:
//   C = (p/4)[A + sqrt(A^2 - 8 k)],  A = L_even - (N1 + N2)/2,  k = ((N2 - N1)/(2 pi))^2
// Only the generic sweeps drove it. The formulas, the even round-up, and the 17/51/30/0.5
// anchors are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeRollerChainLength } from "../../calc-shop.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("N1=17, N2=51, C=30 in, p=0.5 -> 154.49 pitches, round up to 156", () => {
  const r = computeRollerChainLength({ small_teeth_n1: 17, large_teeth_n2: 51, center_distance_in: 30, pitch_in: 0.5 });
  const cp = 30 / 0.5, k = ((51 - 17) / (2 * Math.PI)) ** 2;
  assert.ok(near(r.length_pitches, 2 * cp + (17 + 51) / 2 + k / cp), "L = 2(C/p) + (N1+N2)/2 + k/(C/p)");
  assert.ok(near(r.length_pitches, 154.48803036787726), "~154.49 pitches");
  assert.equal(r.length_even, 156, "154.49 rounds UP to the next even count, 156");
});

test("Corrected center distance back-solves from the even length", () => {
  const r = computeRollerChainLength({ small_teeth_n1: 17, large_teeth_n2: 51, center_distance_in: 30, pitch_in: 0.5 });
  const k = ((51 - 17) / (2 * Math.PI)) ** 2;
  const A = 156 - (17 + 51) / 2;
  assert.ok(near(r.center_corrected_in, (0.5 / 4) * (A + Math.sqrt(A * A - 8 * k))), "C = (p/4)[A + sqrt(A^2 - 8k)]");
  assert.ok(near(r.center_corrected_in, 30.379516589796268), "~30.38 in (grows slightly to take up the round-up)");
  assert.ok(r.center_corrected_in > 30, "the even round-up lengthened the chain, so C increases");
});

test("An exact-even raw length rounds up by 2 (an odd whole count is still bumped)", () => {
  // Equal sprockets (k = 0): L = 2(C/p) + N. With C/p = 20, N = 18 -> L = 58 (even, stays);
  // with C/p = 20.5 -> L = 59 (odd -> 60).
  const even = computeRollerChainLength({ small_teeth_n1: 18, large_teeth_n2: 18, center_distance_in: 10, pitch_in: 0.5 });
  assert.ok(near(even.length_pitches, 58), "2*20 + 18 = 58 pitches exactly");
  assert.equal(even.length_even, 58, "an already-even count is kept");
  const odd = computeRollerChainLength({ small_teeth_n1: 18, large_teeth_n2: 18, center_distance_in: 10.25, pitch_in: 0.5 });
  assert.ok(near(odd.length_pitches, 59), "2*20.5 + 18 = 59 pitches");
  assert.equal(odd.length_even, 60, "an odd count is bumped to the next even");
});

test("Guards: non-integer teeth, non-positive inputs, and overlapping sprockets are refused", () => {
  assert.ok(computeRollerChainLength({ small_teeth_n1: 17.5, large_teeth_n2: 51, center_distance_in: 30, pitch_in: 0.5 }).error, "non-integer teeth refused");
  assert.ok(computeRollerChainLength({ small_teeth_n1: 17, large_teeth_n2: 51, center_distance_in: 0, pitch_in: 0.5 }).error, "zero center refused");
  assert.ok(computeRollerChainLength({ small_teeth_n1: 17, large_teeth_n2: 51, center_distance_in: 30, pitch_in: 0 }).error, "zero pitch refused");
  assert.ok(computeRollerChainLength({ small_teeth_n1: 17, large_teeth_n2: 51, center_distance_in: 1, pitch_in: 0.5 }).error, "overlapping sprockets refused");
});
