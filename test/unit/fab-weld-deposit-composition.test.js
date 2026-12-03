// Diluted weld-deposit composition: value-pin (calc-fab.js).
//
// computeWeldDepositComposition: deposit% = D x base% + (1 - D) x filler%, with D the dilution
//   fraction (welding-metallurgy mixing rule). Only the generic sweeps drove it. The mixing rule is
//   authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeWeldDepositComposition as compute } from "../../calc-fab.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("309L (23% Cr) on carbon steel (0% Cr) at 30% dilution -> 16.1% Cr deposit", () => {
  const r = compute({ dilution_pct: 30, base_pct: 0, filler_pct: 23 });
  assert.ok(near(r.base_contribution_pct, 0.30 * 0), "D x base = 0");
  assert.ok(near(r.filler_contribution_pct, 0.70 * 23), "(1-D) x filler = 16.1");
  assert.ok(near(r.deposit_pct, 0.30 * 0 + 0.70 * 23), "deposit = 16.1% Cr");
  assert.ok(near(r.shift_from_filler_pct, 16.1 - 23), "shift = -6.9% vs the filler nominal");
});

test("Zero dilution deposits the filler chemistry; full dilution the base", () => {
  const none = compute({ dilution_pct: 0, base_pct: 0, filler_pct: 23 });
  assert.ok(near(none.deposit_pct, 23), "D=0 -> filler chemistry");
  const full = compute({ dilution_pct: 100, base_pct: 0, filler_pct: 23 });
  assert.ok(near(full.deposit_pct, 0), "D=100 -> base chemistry");
});

test("Guards: dilution, base, filler each within 0-100%", () => {
  assert.ok(compute({ dilution_pct: 150, base_pct: 0, filler_pct: 23 }).error, "dilution > 100 refused");
  assert.ok(compute({ dilution_pct: 30, base_pct: -5, filler_pct: 23 }).error, "negative base refused");
  assert.ok(compute({ dilution_pct: 30, base_pct: 0, filler_pct: 150 }).error, "filler > 100 refused");
});
