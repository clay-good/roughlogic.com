// Sawmill residue yield: value-pin (calc-sawmill.js).
//
// computeSawmillResidueYield: every cut turns a kerf-width slice into sawdust, so the sawdust share of the wood
//   cut is kerf / (kerf + board thickness). Bark comes off before the saw, so that share applies to the wood
//   inside the bark. The annual lumber gain from a thinner kerf is a share of the LUMBER: (k + t)/(k' + t) - 1.
//   Expected values authored from the published relations, not read from the code. Only the generic sweeps drove
//   it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSawmillResidueYield as compute } from "../../calc-sawmill.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("1/4 in kerf on 1 in boards vs a 1/8 in target, 60% recovery, 12% bark", () => {
  const r = compute({ lumber_recovery_pct: 60, kerf_in: 0.25, target_kerf_in: 0.125, board_thickness_in: 1, alt_board_thickness_in: 2, bark_fraction_pct: 12, annual_lumber_mbf: 5000 });
  assert.ok(near(r.sawdust_share_pct, 0.25 / 1.25 * 100), "k/(k+t) = 20%");
  assert.ok(near(r.target_sawdust_share_pct, 0.125 / 1.125 * 100), "11.11% at the thin kerf");
  assert.ok(near(r.gain_pts, 20 - 0.125 / 1.125 * 100), "8.89 points of wood");
  assert.ok(near(r.residue_pct, 100 - 60), "40% of log is residue");
  assert.ok(near(r.sawdust_of_log_pct, 20 * (100 - 12) / 100), "kerf share applies inside the bark = 17.6%");
  assert.ok(near(r.chips_of_log_pct, 40 - 12 - 17.6), "residue - bark - sawdust = 10.4%");
  assert.ok(near(r.annual_gain_bf, 5000 * 1000 * (1.25 / 1.125 - 1)), "(k+t)/(k'+t) - 1 of the lumber = 555,556 bf");
});

test("the same kerf change is worth less on thicker stock", () => {
  const r = compute({ lumber_recovery_pct: 60, kerf_in: 0.25, target_kerf_in: 0.125, board_thickness_in: 1, alt_board_thickness_in: 2, bark_fraction_pct: 12, annual_lumber_mbf: 5000 });
  assert.ok(near(r.alt_gain_pts, 0.25 / 2.25 * 100 - 0.125 / 2.125 * 100), "2 in stock gains fewer points");
  assert.ok(r.alt_gain_pts < r.gain_pts, "roughly half the gain of 1 in stock");
});
