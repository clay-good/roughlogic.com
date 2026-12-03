// Dividing-head simple (plain) indexing: value-pin (calc-shop.js).
//
// computeDividingHead is first-principles indexing arithmetic for a 40:1 (or any ratio) head:
//   crank turns per division = ratio / N
//   the fractional part x a hole-circle count = the hole move, reported when it is a whole number
// The classic case: 9 equal divisions on a 40:1 head = 40/9 = 4 full turns + 4/9 turn,
// and 4/9 of the 27-hole circle is exactly 12 holes (24 on the 54-hole circle). Only the
// generic sweeps drove it. The 40/9 and the 12/24-hole moves are authored here, not read
// from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeDividingHead } from "../../calc-shop.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("9 divisions on a 40:1 head: 4 full turns + 12 holes on the 27-circle", () => {
  const r = computeDividingHead({ divisions: 9, worm_ratio: 40, circles: "27,54" });
  assert.ok(near(r.turns, 40 / 9), "ratio / N = 40/9 = 4.4444 turns");
  assert.equal(r.full_turns, 4, "4 whole crank turns");
  assert.ok(near(r.fraction, 40 / 9 - 4), "fraction = 4/9 turn");
  const c27 = r.settings.find((s) => s.circle === 27);
  const c54 = r.settings.find((s) => s.circle === 54);
  assert.equal(c27.holes, 12, "4/9 of 27 holes = 12 holes");
  assert.equal(c27.whole, true);
  assert.equal(c54.holes, 24, "4/9 of 54 holes = 24 holes");
});

test("N = ratio gives exactly one whole turn and no plate move", () => {
  const r = computeDividingHead({ divisions: 40, worm_ratio: 40, circles: "15,16,17" });
  assert.ok(near(r.turns, 1), "40/40 = 1 turn");
  assert.equal(r.full_turns, 1);
  assert.ok(near(r.fraction, 0), "no fractional move");
});

test("A circle that does not divide evenly is not offered", () => {
  // 7 divisions on a 40:1 head = 40/7 = 5 + 5/7 turn; 5/7 of a 16-hole circle is 11.43,
  // not a whole number, so the 16-circle cannot index it.
  const r = computeDividingHead({ divisions: 7, worm_ratio: 40, circles: "16" });
  const c16 = r.settings.find((s) => s.circle === 16);
  assert.equal(c16.whole, false, "5/7 x 16 is not a whole number of holes");
  assert.equal(c16.holes, null);
});

test("Angular indexing: one turn = 360/ratio degrees", () => {
  // On a 40:1 head one crank turn moves the work 9 deg; 9 deg of work = exactly 1 turn.
  const r = computeDividingHead({ index_by: "angle", angle_deg: 9, worm_ratio: 40, circles: "27" });
  assert.ok(near(r.turns, 9 * 40 / 360), "turns = angle x ratio / 360 = 1");
  assert.ok(near(r.turns, 1));
});

test("Guards: zero divisions, non-positive ratio, and no hole circles are refused", () => {
  assert.ok(computeDividingHead({ divisions: 0, worm_ratio: 40, circles: "27" }).error, "zero divisions refused");
  assert.ok(computeDividingHead({ divisions: 9, worm_ratio: 0, circles: "27" }).error, "zero ratio refused");
  assert.ok(computeDividingHead({ divisions: 9, worm_ratio: 40, circles: "" }).error, "no hole circles refused");
});
