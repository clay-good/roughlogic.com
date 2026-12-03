// Hay dry matter and safe-storage flag: value-pin (calc-agriculture.js).
//
// computeHayDryMatter: dry matter = bale weight x (1 - moisture), weight at a target moisture =
//   dry matter / (1 - target), and a storage flag against a safe-moisture ceiling (NRCS / extension
//   safe-storage guidance, ~18% for large packages). Only the generic sweeps drove it. The balance is
//   authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeHayDryMatter as compute } from "../../calc-agriculture.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("1200 lb bale at 22% moisture -> 936 lb DM, 1101 lb at 15%, above the 18% ceiling", () => {
  const r = compute({ bale_weight_lb: 1200, moisture_pct: 22, target_moisture_pct: 15, safe_threshold_pct: 18 });
  assert.ok(near(r.dry_matter_lb, 1200 * (1 - 22 / 100)), "DM = weight x (1 - moisture) = 936");
  assert.ok(near(r.weight_at_target_lb, 936 / (1 - 15 / 100)), "DM / (1 - target) = 1101.18");
  assert.ok(near(r.weight_at_target_lb, 1101.1765, 1e-3), "~1101 lb at 15%");
  assert.equal(r.over_threshold, true, "22% is above the 18% safe ceiling");
});

test("At or below the ceiling the flag clears; dry matter is conserved across moistures", () => {
  const r = compute({ bale_weight_lb: 1000, moisture_pct: 12, target_moisture_pct: 15, safe_threshold_pct: 18 });
  assert.equal(r.over_threshold, false, "12% is below 18%");
  assert.ok(near(r.dry_matter_lb, 1000 * 0.88), "880 lb DM");
  assert.ok(near(r.dry_matter_lb, r.weight_at_target_lb * (1 - 15 / 100)), "same DM when restated at 15%");
});

test("Guards: non-positive bale, moisture out of range, non-positive ceiling", () => {
  assert.ok(compute({ bale_weight_lb: 0, moisture_pct: 22 }).error, "zero bale refused");
  assert.ok(compute({ bale_weight_lb: 1200, moisture_pct: 100 }).error, "100% moisture refused");
  assert.ok(compute({ bale_weight_lb: 1200, moisture_pct: 22, safe_threshold_pct: 0 }).error, "zero ceiling refused");
});
