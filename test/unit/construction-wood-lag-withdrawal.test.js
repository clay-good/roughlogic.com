// NDS 12.2.1 lag-screw withdrawal: value-pin (calc-construction.js).
//
// computeWoodLagWithdrawal gives the reference withdrawal W = 1,800*G^1.5*D^0.75
// (lb per in of thread penetration) and the capacity W*p_thread*CD*Ceg, with the
// end-grain factor Ceg = 0.75. Only the generic sweeps drove it. The 1,800
// coefficient, the 3/2 and 3/4 power-law exponents, and the 0.75 end-grain
// factor are the NDS 12.2 values, authored here from the standard.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeWoodLagWithdrawal } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

const W = (g, d) => 1800 * Math.pow(g, 1.5) * Math.pow(d, 0.75);

test("1/2 in lag in DF-L, 4 in penetration, matches the NDS 12.2.1 recompute", () => {
  const r = computeWoodLagWithdrawal({ g: 0.50, d_in: 0.5, p_thread_in: 4, cd: 1.0, end_grain: "no" });
  assert.ok(near(r.w_lbin, W(0.5, 0.5)), "W = 1800*G^1.5*D^0.75");
  assert.ok(near(r.w_lbin, 378.4033868641715, 1e-6), "W = 378.4 lb/in");
  assert.equal(r.ceg, 1.0, "Ceg = 1.0 for side-grain withdrawal");
  assert.ok(near(r.z_w, W(0.5, 0.5) * 4), "capacity = W * penetration");
  assert.ok(near(r.z_w, 1513.613547456686, 1e-6), "~1514 lb");
});

test("Withdrawal scales with the 3/4 power of diameter, not linearly", () => {
  const small = computeWoodLagWithdrawal({ g: 0.50, d_in: 0.5, p_thread_in: 4 }).w_lbin;
  const big = computeWoodLagWithdrawal({ g: 0.50, d_in: 1.0, p_thread_in: 4 }).w_lbin;
  assert.ok(near(big / small, Math.pow(2, 0.75)), "doubling D raises W by 2^0.75 = 1.68, not 2");
});

test("Withdrawal scales with the 3/2 power of specific gravity", () => {
  const spf = computeWoodLagWithdrawal({ g: 0.42, d_in: 0.5, p_thread_in: 4 }).w_lbin;
  const dfl = computeWoodLagWithdrawal({ g: 0.50, d_in: 0.5, p_thread_in: 4 }).w_lbin;
  assert.ok(near(dfl / spf, Math.pow(0.50 / 0.42, 1.5)), "ratio tracks (G1/G2)^1.5");
});

test("End grain cuts the capacity by Ceg = 0.75", () => {
  const side = computeWoodLagWithdrawal({ g: 0.50, d_in: 0.5, p_thread_in: 4, end_grain: "no" });
  const end = computeWoodLagWithdrawal({ g: 0.50, d_in: 0.5, p_thread_in: 4, end_grain: "yes" });
  assert.equal(end.ceg, 0.75, "Ceg = 0.75 in end grain");
  assert.ok(near(end.z_w / side.z_w, 0.75), "end-grain capacity is 75% of side grain");
});

test("Capacity is linear in penetration and in the load-duration factor", () => {
  const base = computeWoodLagWithdrawal({ g: 0.50, d_in: 0.5, p_thread_in: 4, cd: 1.0 });
  const deep = computeWoodLagWithdrawal({ g: 0.50, d_in: 0.5, p_thread_in: 8, cd: 1.0 });
  const wind = computeWoodLagWithdrawal({ g: 0.50, d_in: 0.5, p_thread_in: 4, cd: 1.6 });
  assert.ok(near(deep.z_w, 2 * base.z_w), "double the penetration, double the capacity");
  assert.ok(near(wind.z_w, 1.6 * base.z_w), "CD = 1.6 raises the capacity 60%");
});

test("Non-positive inputs and a bad end-grain flag are refused", () => {
  assert.ok(computeWoodLagWithdrawal({ g: 0, d_in: 0.5, p_thread_in: 4 }).error, "zero G refused");
  assert.ok(computeWoodLagWithdrawal({ g: 0.5, d_in: 0, p_thread_in: 4 }).error, "zero diameter refused");
  assert.ok(computeWoodLagWithdrawal({ g: 0.5, d_in: 0.5, p_thread_in: 0 }).error, "zero penetration refused");
  assert.ok(computeWoodLagWithdrawal({ g: 0.5, d_in: 0.5, p_thread_in: 4, end_grain: "maybe" }).error, "bad end-grain flag refused");
});
