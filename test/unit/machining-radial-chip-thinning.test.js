// Radial chip thinning factor: value-pin (calc-machining.js).
//
// computeRadialChipThinning: for a radial width of cut ae below half the cutter diameter D, the chip is
//   thinner than the programmed feed, so RCTF = 1 / (2 sqrt((ae/D) - (ae/D)^2)) and the compensated feed
//   fz_prog = fz_target x RCTF; at half immersion and above RCTF = 1.0. Only the generic sweeps drove it.
//   The thinning factor is authored here from the milling geometry, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeRadialChipThinning as compute } from "../../calc-machining.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("ae 0.05 in a 0.5 in cutter (ae/D = 0.1) -> RCTF 1.6667, feed 0.004 -> 0.006667", () => {
  const r = compute({ ae_in: 0.05, d_in: 0.5, fz_target: 0.004 });
  assert.ok(near(r.ratio, 0.1), "ae/D");
  assert.ok(near(r.rctf, 1 / (2 * Math.sqrt(0.1 - 0.1 * 0.1))), "1/(2 sqrt(r - r^2))");
  assert.ok(near(r.rctf, 1.666667, 1e-5), "~1.6667");
  assert.ok(near(r.fz_prog, 0.004 * r.rctf), "fz x RCTF");
});

test("At half immersion and above there is no thinning: RCTF = 1.0", () => {
  const half = compute({ ae_in: 0.25, d_in: 0.5, fz_target: 0.004 });
  assert.ok(near(half.rctf, 1.0), "ae/D = 0.5 -> RCTF 1");
  const slot = compute({ ae_in: 0.5, d_in: 0.5, fz_target: 0.004 });
  assert.ok(near(slot.rctf, 1.0), "full slot -> RCTF 1");
  assert.ok(near(slot.fz_prog, 0.004), "feed unchanged");
});

test("Guards: non-positive cutter diameter or width, negative chip load", () => {
  assert.ok(compute({ ae_in: 0.05, d_in: 0, fz_target: 0.004 }).error, "zero diameter refused");
  assert.ok(compute({ ae_in: 0, d_in: 0.5, fz_target: 0.004 }).error, "zero width refused");
  assert.ok(compute({ ae_in: 0.05, d_in: 0.5, fz_target: -1 }).error, "negative chip load refused");
});
