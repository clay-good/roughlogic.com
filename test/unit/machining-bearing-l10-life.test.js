// Bearing L10 rating life: value-pin (calc-machining.js).
//
// computeBearingL10Life is the ISO 281 / ABMA basic rating life:
// L10 = (C/P)^p * 10^6 revolutions, L10h = L10 / (60*rpm) hours, with the load
// exponent p = 3 for ball bearings and 10/3 for roller bearings. Life scales as
// the cube (ball) of the dynamic-rating-to-load ratio. Only the generic bounds
// sweeps drove it; no test pinned the values. They are the ISO 281 formula, not
// read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeBearingL10Life } from "../../calc-machining.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const base = { dynamic_rating_lbf: 5000, equivalent_load_lbf: 1000, speed_rpm: 1750, bearing_type: "ball" };

test("L10 = (C/P)^p * 1e6 rev, L10h = L10/(60*rpm); ball p = 3", () => {
  const r = computeBearingL10Life(base);
  assert.equal(r.p_exp, 3, "ball exponent");
  assert.ok(near(r.l10_rev, Math.pow(5000 / 1000, 3) * 1e6), "L10 = (C/P)^3 x 1e6");
  assert.ok(near(r.l10_rev, 125e6), "5^3 x 1e6 = 125 million rev");
  assert.ok(near(r.l10_hr, 125e6 / (60 * 1750)), "L10h = L10/(60 rpm)");
  assert.ok(Math.abs(r.l10_hr - 1190.48) < 0.05, `~1190 hr, got ${r.l10_hr}`);
});

test("Roller bearings use p = 10/3 and outlast a ball bearing at the same ratio", () => {
  const roller = computeBearingL10Life({ ...base, bearing_type: "roller" });
  assert.ok(near(roller.p_exp, 10 / 3), "roller exponent 10/3");
  assert.ok(near(roller.l10_rev, Math.pow(5, 10 / 3) * 1e6), "L10 = (C/P)^(10/3) x 1e6");
  // higher exponent + ratio > 1 -> longer life than the ball
  assert.ok(roller.l10_rev > computeBearingL10Life(base).l10_rev, "roller outlasts ball");
});

test("Ball life scales as the cube of the load ratio: doubling the load cuts it to an eighth", () => {
  const b = computeBearingL10Life(base);
  const heavier = computeBearingL10Life({ ...base, equivalent_load_lbf: 2000 });
  assert.ok(near(heavier.l10_rev, b.l10_rev / 8), "2x load -> 1/8 life");
  const lighter = computeBearingL10Life({ ...base, equivalent_load_lbf: 500 });
  assert.ok(near(lighter.l10_rev, b.l10_rev * 8), "half load -> 8x life");
});

test("Hours scale inversely with speed at a fixed load", () => {
  const b = computeBearingL10Life(base);
  const faster = computeBearingL10Life({ ...base, speed_rpm: 3500 });
  assert.ok(near(faster.l10_hr, b.l10_hr / 2), "2x rpm -> half the hours");
  assert.ok(near(faster.l10_rev, b.l10_rev), "revolutions unchanged by speed");
});

test("Invalid inputs are refused", () => {
  assert.ok(computeBearingL10Life({ ...base, dynamic_rating_lbf: 0 }).error, "C <= 0");
  assert.ok(computeBearingL10Life({ ...base, equivalent_load_lbf: 0 }).error, "P <= 0");
  assert.ok(computeBearingL10Life({ ...base, speed_rpm: 0 }).error, "rpm <= 0");
  assert.ok(computeBearingL10Life({ ...base, bearing_type: "needle" }).error, "unknown type");
});
