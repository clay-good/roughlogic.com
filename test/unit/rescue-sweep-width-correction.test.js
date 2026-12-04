// Sweep-width correction: value-pin (calc-rescue.js).
//
// computeSweepWidthCorrection: corrected width = uncorrected x weather x speed x fatigue
//   factors; total factor is their product; reduction = (1 - total) x 100%. Each factor
//   degrades detection. Authored from the sweep-width correction model, not the code. Only the
//   generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSweepWidthCorrection as compute } from "../../calc-rescue.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("200 ft uncorrected, weather 0.8, speed 0.9, fatigue 0.9", () => {
  const r = compute({ uncorrected_width_ft: 200, weather_factor: 0.8, speed_factor: 0.9, fatigue_factor: 0.9 });
  assert.ok(near(r.total_factor, 0.8 * 0.9 * 0.9), "product = 0.648");
  assert.ok(near(r.corrected_width_ft, 200 * 0.648), "200 x 0.648 = 129.6 ft");
  assert.ok(near(r.reduction_pct, (1 - 0.648) * 100), "35.2% off");
});

test("a weather factor above 1 is rejected (weather only degrades)", () => {
  const r = compute({ uncorrected_width_ft: 200, weather_factor: 1.2, speed_factor: 0.9, fatigue_factor: 0.9 });
  assert.ok(r.error, "weather factor must be in (0, 1]");
});
