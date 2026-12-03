// Missing end diameter from a taper spec (the lathe-setup inverse): value-pin (calc-shop.js).
//
// computeTaperDiameter inverts the taper tile:
//   change = (TPF / 12) L ; small end = known - change, large end = known + change
//   compound angle per side = atan(TPF / 24)  (depends only on TPF, not length or diameter)
// Only the generic sweeps drove it. The +/- (TPF/12)L rule and the atan(TPF/24) angle are
// authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeTaperDiameter } from "../../calc-shop.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Large end 1.0 in, 0.6 in/ft, L=3 -> drops 0.15 to a 0.85 small end", () => {
  const r = computeTaperDiameter({ known_dia_in: 1.0, known_end: "large", taper_per_foot: 0.6, length_in: 3 });
  assert.ok(near(r.change_in, (0.6 / 12) * 3), "change = (TPF/12) L = 0.15 in");
  assert.ok(near(r.small_dia_in, 1.0 - 0.15), "small = large - change");
  assert.ok(near(r.small_dia_in, 0.85));
  assert.ok(near(r.missing_dia_in, 0.85), "the missing (small) end is reported");
  assert.ok(near(r.angle_per_side_deg, Math.atan(0.6 / 24) * 180 / Math.PI), "angle per side = atan(TPF/24)");
  assert.ok(near(r.angle_per_side_deg, 1.4320961841646462));
});

test("Known small end adds the change to reach the large end", () => {
  const r = computeTaperDiameter({ known_dia_in: 0.85, known_end: "small", taper_per_foot: 0.6, length_in: 3 });
  assert.ok(near(r.large_dia_in, 0.85 + 0.15), "large = small + change");
  assert.ok(near(r.missing_dia_in, 1.0), "the missing (large) end is reported");
  // The compound angle is the same regardless of which end is known.
  assert.ok(near(r.angle_per_side_deg, Math.atan(0.6 / 24) * 180 / Math.PI));
});

test("Guards: bad end, non-positive inputs, and a taper that eats the whole diameter are refused", () => {
  assert.ok(computeTaperDiameter({ known_dia_in: 1, known_end: "middle", taper_per_foot: 0.6, length_in: 3 }).error, "bad end refused");
  assert.ok(computeTaperDiameter({ known_dia_in: 0, known_end: "large", taper_per_foot: 0.6, length_in: 3 }).error, "zero diameter refused");
  assert.ok(computeTaperDiameter({ known_dia_in: 1, known_end: "large", taper_per_foot: 0, length_in: 3 }).error, "zero TPF refused");
  assert.ok(computeTaperDiameter({ known_dia_in: 1, known_end: "large", taper_per_foot: 10, length_in: 3 }).error, "small end <= 0 refused");
});
