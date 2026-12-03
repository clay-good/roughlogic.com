// Dovetail-slide measurement over two rods: value-pin (calc-shop.js).
//
// computeDovetailOverPins is first-principles dovetail metrology:
//   offset k = D(1 + cot(alpha/2))
//   male (external):  over-rods = flat + k
//   female (internal): over-rods = flat - k
// For the common 60-degree dovetail cot(30) = sqrt3, so k = 2.732 D. Only the generic
// sweeps drove it. The k formula and the 60-degree 2.000/0.500 anchor are authored here,
// not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeDovetailOverPins } from "../../calc-shop.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("60-deg male, 2.000 in flat, 0.500 in rods -> 3.366 in over the rods", () => {
  const r = computeDovetailOverPins({ dovetail_type: "male", known: "flat", dimension_in: 2.0, pin_dia_in: 0.5, angle_deg: 60 });
  assert.ok(near(r.cot_half, 1 / Math.tan(30 * Math.PI / 180)), "cot(alpha/2) = cot(30) = sqrt3");
  assert.ok(near(r.cot_half, Math.sqrt(3)));
  assert.ok(near(r.offset_in, 0.5 * (1 + Math.sqrt(3))), "k = D(1 + cot(30)) = 2.732 x 0.5");
  assert.ok(near(r.offset_in, 1.3660254037844388));
  assert.ok(near(r.over_pins_in, 2.0 + r.offset_in), "male: over-rods = flat + k");
  assert.ok(near(r.over_pins_in, 3.366025403784439));
});

test("Female dovetail subtracts the offset (rods sit inside the opening)", () => {
  const r = computeDovetailOverPins({ dovetail_type: "female", known: "flat", dimension_in: 2.0, pin_dia_in: 0.5, angle_deg: 60 });
  assert.ok(near(r.over_pins_in, 2.0 - r.offset_in), "female: over-rods = flat - k");
  assert.ok(near(r.over_pins_in, 0.6339745962155612));
});

test("Round-trip: measured over-rods backs out the original flat", () => {
  const fwd = computeDovetailOverPins({ dovetail_type: "male", known: "flat", dimension_in: 2.0, pin_dia_in: 0.5, angle_deg: 60 });
  const inv = computeDovetailOverPins({ dovetail_type: "male", known: "over_pins", dimension_in: fwd.over_pins_in, pin_dia_in: 0.5, angle_deg: 60 });
  assert.ok(near(inv.flat_in, 2.0), "solving from over-rods recovers the 2.000 in flat");
});

test("Guards: bad type/known, non-positive inputs, and an out-of-range angle are refused", () => {
  assert.ok(computeDovetailOverPins({ dovetail_type: "side", known: "flat", dimension_in: 2, pin_dia_in: 0.5, angle_deg: 60 }).error, "bad type refused");
  assert.ok(computeDovetailOverPins({ dovetail_type: "male", known: "flat", dimension_in: 0, pin_dia_in: 0.5, angle_deg: 60 }).error, "zero dimension refused");
  assert.ok(computeDovetailOverPins({ dovetail_type: "male", known: "flat", dimension_in: 2, pin_dia_in: 0, angle_deg: 60 }).error, "zero rod refused");
  assert.ok(computeDovetailOverPins({ dovetail_type: "male", known: "flat", dimension_in: 2, pin_dia_in: 0.5, angle_deg: 180 }).error, "180 deg refused");
});
