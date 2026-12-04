// Rigging shock (impact) load: value-pin (calc-arborist.js).
//
// computeTreeRiggingShock: a piece dropped a distance before the line tightens peaks at P = W (1 + sqrt(1 +
//   2h/delta)), where delta is the rope stretch (elongation% x rope length) -- the sudden-load / impact
//   formula from an energy balance; the multiplier is P/W. Only the generic sweeps drove it. The impact
//   relation is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeTreeRiggingShock as compute } from "../../calc-arborist.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("500 lb, 4 ft drop, 50 ft rope, 5% elong -> 2.5 ft stretch, 1524.7 lb peak, 3.05x", () => {
  const r = compute({ static_weight_lb: 500, drop_ft: 4, rope_length_ft: 50, elong_pct: 5 });
  assert.ok(near(r.stretch_ft, 5 / 100 * 50), "elong% x rope = 2.5 ft");
  assert.ok(near(r.peak_load_lb, 500 * (1 + Math.sqrt(1 + 2 * 4 / 2.5))), "W(1 + sqrt(1 + 2h/delta))");
  assert.ok(near(r.multiplier, r.peak_load_lb / 500), "peak / static = 3.05x");
  assert.ok(near(r.peak_load_lb, 1524.7, 0.1), "~1525 lb on a 500 lb piece");
});

test("A dead drop onto a slack line (zero drop) is just the static weight doubled... no, 2x at h=delta", () => {
  const r = compute({ static_weight_lb: 500, drop_ft: 0, rope_length_ft: 50, elong_pct: 5 });
  assert.ok(near(r.multiplier, 2), "no free fall -> 1 + sqrt(1) = 2x (the classic suddenly-applied load)");
});

test("More rope stretch (softer system) lowers the peak load", () => {
  const stiff = compute({ static_weight_lb: 500, drop_ft: 4, rope_length_ft: 50, elong_pct: 3 }).peak_load_lb;
  const soft = compute({ static_weight_lb: 500, drop_ft: 4, rope_length_ft: 50, elong_pct: 20 }).peak_load_lb;
  assert.ok(soft < stiff, "a stretchier rope absorbs the drop");
});

test("Guards: non-positive weight/rope/elong, negative drop", () => {
  assert.ok(compute({ static_weight_lb: 0, drop_ft: 4, rope_length_ft: 50 }).error, "zero weight refused");
  assert.ok(compute({ static_weight_lb: 500, drop_ft: -1, rope_length_ft: 50 }).error, "negative drop refused");
  assert.ok(compute({ static_weight_lb: 500, drop_ft: 4, rope_length_ft: 50, elong_pct: 0 }).error, "zero elongation refused");
});
