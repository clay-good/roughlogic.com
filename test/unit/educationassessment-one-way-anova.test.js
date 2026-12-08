// One-way ANOVA: value-pin (calc-educationassessment.js).
//
// computeOneWayAnova: SSB = sum n_i (mean_i - grand)^2, SSW = sum (x - group mean)^2;
//   F = (SSB/(k-1)) / (SSW/(N-k)); eta^2 = SSB / (SSB + SSW). Authored from the ANOVA
//   decomposition, not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeOneWayAnova as compute } from "../../calc-educationassessment.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("three groups 1-2-3 / 4-5-6 / 7-8-9 -> F 27, eta^2 0.9", () => {
  const r = compute({ groups_text: "1 2 3\n4 5 6\n7 8 9" });
  // group means 2, 5, 8; grand 5. SSB = 3(9) + 3(0) + 3(9) = 54; within each group (1,2,3) SSW += 2.
  assert.ok(near(r.ss_between, 3 * 9 + 0 + 3 * 9), "SSB = 54");
  assert.ok(near(r.ss_within, 2 * 3), "SSW = 6");
  assert.equal(r.df_between, 2, "k - 1");
  assert.equal(r.df_within, 6, "N - k");
  assert.ok(near(r.ms_between, 54 / 2), "27");
  assert.ok(near(r.ms_within, 6 / 6), "1");
  assert.ok(near(r.f_stat, 27 / 1), "MSB/MSW = 27");
  assert.ok(near(r.eta_squared, 54 / (54 + 6)), "SSB/SST = 0.9");
  assert.equal(r.significant, true);
});

test("a non-numeric token in a group is rejected", () => {
  const r = compute({ groups_text: "1 2 3\n4 5 6\n7 8 9O" });
  assert.ok(r.error, "9O is not a number");
});

test("one-way ANOVA: alpha sets the significance cut (2026-12-07)", () => {
  const base = compute({ groups_text: "1 2 3\n2 3 4\n3 4 5" });
  // Means 2, 3, 4; SSB = 3 x (1 + 0 + 1) = 6, SSW = 6 x 1 = 6 -> F = (6/2) / (6/6) = 3 on (2, 6) df, p = 0.125.
  assert.ok(Math.abs(base.f_stat - 3) < 1e-12);
  assert.equal(base.significant, false);
  assert.equal(compute({ groups_text: "1 2 3\n2 3 4\n3 4 5", alpha: 0.2 }).significant, true);
  for (const bad of [0, 1, 2]) assert.ok("error" in compute({ groups_text: "1 2 3\n2 3 4\n3 4 5", alpha: bad }), String(bad));
});
