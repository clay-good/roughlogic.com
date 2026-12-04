import test from "node:test";
import assert from "node:assert/strict";
import { computeSplitPhaseLegBalance as compute } from "../../calc-reliefpower.js";

// Expected values authored from the published 120/240 V split-phase model
// (WINCO Portable Generator Load Balancing Guide): a 240 V load draws the same
// current on both legs, a 120 V load only on its own leg. Each leg's current is
// the 240 V current plus the sum of that leg's 120 V currents, compared with the
// per-leg rating (rated watts / 240 V unless stated). The neutral carries the
// difference between the two legs' 120 V currents; total watts = 240*I_240 +
// 120*(I_L1_120 + I_L2_120).
const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("a 7200 W set derives a 30 A per-leg rating and reports the heavier leg", () => {
  // leg rating = 7200 / 240 = 30 A. L1 carries 20 A of 120 V load, L2 carries 10 A.
  const r = compute({ rated_w: 7200, per_leg_rating_a: 0, load_240_a: 0, l1_load1_a: 20, l2_load1_a: 10 });
  assert.ok(near(r.leg_rating_a, 7200 / 240)); // 30 A
  assert.ok(near(r.l1_a, 20));
  assert.ok(near(r.l2_a, 10));
  assert.ok(near(r.l1_pct, 100 * 20 / 30)); // 66.67%
  assert.ok(near(r.l2_pct, 100 * 10 / 30)); // 33.33%
  assert.ok(near(r.neutral_a, 10)); // |20 - 10|
  assert.ok(near(r.total_w, (20 + 10) * 120)); // 3600 W
  assert.ok(near(r.total_pct, 50));
  assert.ok(near(r.balanced_leg_a, (20 + 10) / 2)); // 15 A each if evened out
  assert.equal(r.heavier_leg, "L1");
  assert.equal(r.leg_over, false);
  assert.equal(r.total_over, false);
  assert.equal(r.verdict, "both legs within the per-leg rating");
});

test("an imbalanced load overloads a leg while the total is still under rating", () => {
  // L1 = 35 A > 30 A rating; total = (35+5)*120 = 4800 W < 7200 W rating.
  const r = compute({ rated_w: 7200, per_leg_rating_a: 30, load_240_a: 0, l1_load1_a: 35, l2_load1_a: 5 });
  assert.ok(near(r.l1_a, 35));
  assert.ok(near(r.l2_a, 5));
  assert.ok(near(r.neutral_a, 30)); // |35 - 5|
  assert.ok(near(r.total_w, 4800));
  assert.equal(r.leg_over, true);
  assert.equal(r.total_over, false);
  assert.equal(r.leg_over_while_total_not, true);
  assert.equal(r.heavier_leg, "L1");
  assert.match(r.verdict, /A LEG IS OVER/);
});

test("a 240 V load loads both legs equally, leaving a zero neutral", () => {
  const r = compute({ rated_w: 7200, per_leg_rating_a: 30, load_240_a: 10, l1_load1_a: 5, l2_load1_a: 5 });
  assert.ok(near(r.l1_a, 15)); // 10 (240V) + 5 (120V)
  assert.ok(near(r.l2_a, 15));
  assert.ok(near(r.neutral_a, 0)); // 120 V loads equal
  assert.ok(near(r.total_w, 10 * 240 + (5 + 5) * 120)); // 3600 W
  assert.equal(r.heavier_leg, "neither");
});
