// Wheel offset / backspacing conversion (TRA): value-pin (calc-mechanic.js).
//
// computeWheelOffsetBackspacing converts between ET offset (mm) and backspacing (in):
//   overall width = rim_width + 1 (the ~1 in of flanges beyond the bead seat)
//   backspacing = rim/2 + 0.5 + offset/25.4 ; offset = (backspacing - rim/2 - 0.5) x 25.4
//   frontspacing = overall width - backspacing
// Only the generic sweeps drove it. The +1 overall width, the 0.5 per flange, and the 25.4 mm/in
// are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeWheelOffsetBackspacing } from "../../calc-mechanic.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("8 in rim, +45 mm offset -> 6.27 in backspacing, 9 in overall", () => {
  const r = computeWheelOffsetBackspacing({ rim_width_in: 8, offset_mm: 45, backspacing_in: 0 });
  assert.equal(r.overall_width_in, 9, "overall = rim + 1");
  assert.ok(near(r.backspacing_out_in, 8 / 2 + 0.5 + 45 / 25.4), "backspacing = rim/2 + 0.5 + offset/25.4");
  assert.ok(near(r.backspacing_out_in, 6.271653543307087));
  assert.equal(r.offset_mm_out, 45);
  assert.ok(near(r.frontspacing_in, 9 - r.backspacing_out_in), "frontspacing = overall - backspacing");
});

test("Solving the other way: 6 in backspacing on an 8 in rim -> +38.1 mm offset", () => {
  const r = computeWheelOffsetBackspacing({ rim_width_in: 8, offset_mm: 0, backspacing_in: 6 });
  assert.equal(r.backspacing_out_in, 6);
  assert.ok(near(r.offset_mm_out, (6 - 8 / 2 - 0.5) * 25.4), "offset = (backspacing - rim/2 - 0.5) x 25.4");
  assert.ok(near(r.offset_mm_out, 38.099999999999994));
  assert.equal(r.frontspacing_in, 3);
});

test("A more positive offset pulls the wheel inboard (more backspacing)", () => {
  const low = computeWheelOffsetBackspacing({ rim_width_in: 8, offset_mm: 0 });
  const high = computeWheelOffsetBackspacing({ rim_width_in: 8, offset_mm: 45 });
  assert.ok(high.backspacing_out_in > low.backspacing_out_in, "+45 mm moves the wheel inboard");
  assert.ok(near(high.backspacing_out_in - low.backspacing_out_in, 45 / 25.4), "by offset/25.4 in");
});

test("Guards: non-positive rim, a negative backspacing, and a face outside the wheel", () => {
  assert.ok(computeWheelOffsetBackspacing({ rim_width_in: 0, offset_mm: 45 }).error, "zero rim refused");
  assert.ok(computeWheelOffsetBackspacing({ rim_width_in: 8, offset_mm: 0, backspacing_in: -1 }).error, "negative backspacing refused");
  assert.ok(computeWheelOffsetBackspacing({ rim_width_in: 8, offset_mm: 0, backspacing_in: 20 }).error, "backspacing past the wheel width refused");
});
