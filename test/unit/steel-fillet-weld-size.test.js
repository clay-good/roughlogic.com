// AISC fillet-weld detailing (size window): value-pin (calc-steel.js).
//
// computeSteelFilletWeldSize gives the AISC 360-22 fillet-weld geometry: the
// Table J2.4 minimum leg by the thinner part joined, the J2.2b maximum leg along
// an edge (full thickness under 1/4 in, thickness minus 1/16 at or over 1/4),
// the equal-leg effective throat te = 0.707*w, and the 4w minimum length. Only
// the generic bounds sweeps drove it; no test pinned the values. They are the
// AISC J2 detailing rules, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSteelFilletWeldSize } from "../../calc-steel.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const base = { t1_in: 0.5, t2_in: 0.375, w_in: 0.25 };

test("Thinner part, Table J2.4 min leg, J2.2b max leg, te = 0.707w, min length 4w", () => {
  const r = computeSteelFilletWeldSize(base);
  assert.equal(r.t_thin, 0.375, "thinner of the two parts");
  assert.equal(r.min_leg_in, 0.1875, "3/16 min for 1/4 < t <= 1/2");
  assert.ok(near(r.max_leg_in, 0.375 - 0.0625), "max = t - 1/16 at/over 1/4 in");
  assert.equal(r.max_leg_in, 0.3125, "5/16 max");
  assert.ok(near(r.te_in, 0.707 * 0.25), "te = 0.707 w");
  assert.ok(Math.abs(r.te_in - 0.17675) < 1e-9, "te = 0.17675 in");
  assert.ok(near(r.min_len_in, 4 * 0.25), "min length = 4w = 1.0 in");
  assert.ok(/complies/i.test(r.window_flag), "1/4 leg is within the window");
});

test("Table J2.4 minimum leg steps with the thinner part", () => {
  const minLeg = (t) => computeSteelFilletWeldSize({ t1_in: 1, t2_in: t, w_in: 0 }).min_leg_in;
  assert.equal(minLeg(0.25), 0.125, "1/8 up to 1/4");
  assert.equal(minLeg(0.50), 0.1875, "3/16 over 1/4 to 1/2");
  assert.equal(minLeg(0.51), 0.25, "1/4 over 1/2 to 3/4");
  assert.equal(minLeg(0.76), 0.3125, "5/16 over 3/4");
});

test("Max leg is the full thickness below 1/4 in, thickness minus 1/16 at or above", () => {
  assert.ok(near(computeSteelFilletWeldSize({ t1_in: 0.2, t2_in: 0.2, w_in: 0 }).max_leg_in, 0.2), "under 1/4: full thickness");
  assert.ok(near(computeSteelFilletWeldSize({ t1_in: 0.5, t2_in: 0.5, w_in: 0 }).max_leg_in, 0.5 - 0.0625), "at/over 1/4: t - 1/16");
});

test("The window flag catches an under-min or over-max chosen leg", () => {
  assert.ok(/BELOW/i.test(computeSteelFilletWeldSize({ ...base, w_in: 0.125 }).window_flag), "1/8 < 3/16 min");
  assert.ok(/EXCEEDS/i.test(computeSteelFilletWeldSize({ ...base, w_in: 0.375 }).window_flag), "3/8 > 5/16 max");
  const skipped = computeSteelFilletWeldSize({ ...base, w_in: 0 });
  assert.equal(skipped.te_in, null, "no leg -> no throat");
  assert.ok(/enter a chosen leg/i.test(skipped.window_flag), "prompt to enter a leg");
});

test("Invalid inputs are refused", () => {
  assert.ok(computeSteelFilletWeldSize({ ...base, t1_in: 0 }).error, "t1 <= 0");
  assert.ok(computeSteelFilletWeldSize({ ...base, t2_in: 0 }).error, "t2 <= 0");
  assert.ok(computeSteelFilletWeldSize({ ...base, w_in: -1 }).error, "negative leg");
});
