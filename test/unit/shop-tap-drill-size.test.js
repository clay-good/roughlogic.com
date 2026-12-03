// Tap-drill size for a target percent of full thread: value-pin (calc-shop.js).
//
// computeTapDrillSize is first-principles 60-degree thread geometry:
//   % of full thread = 76.98 (D_major - D_drill) TPI   (76.98 = 1 / 0.012990)
//   so D_drill = D_major - % / (76.98 TPI)
// The textbook case 1/4-20 at 75% gives 0.2013 in, which rounds to the #7 drill (0.201 in).
// Only the generic sweeps drove it. The 76.98 constant and the 1/4-20 anchor are authored
// here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeTapDrillSize } from "../../calc-shop.js";

const K = 76.98;
const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("1/4-20 at 75% thread -> 0.2013 in theoretical (the #7 drill)", () => {
  const r = computeTapDrillSize({ thread_standard: "inch", major_dia_in: 0.25, tpi: 20, thread_percent: 75 });
  assert.ok(near(r.drill_dia_in, 0.25 - 75 / (K * 20)), "D_major - % / (76.98 TPI)");
  assert.ok(near(r.drill_dia_in, 0.20128604832424007), "~0.2013 in, i.e. a #7 drill");
  assert.ok(near(r.drill_dia_mm, r.drill_dia_in * 25.4), "mm = in x 25.4");
  assert.ok(near(r.pitch_in, 1 / 20), "pitch = 1 / TPI");
});

test("Nearest 1/64 is 13/64, and its resulting thread percent is reported", () => {
  const r = computeTapDrillSize({ thread_standard: "inch", major_dia_in: 0.25, tpi: 20, thread_percent: 75 });
  assert.ok(near(r.nearest_64th_in, 13 / 64), "13/64 = 0.203125 in");
  // % at 13/64 = 76.98 (0.25 - 0.203125) 20
  assert.ok(near(r.nearest_64th_percent, K * (0.25 - 13 / 64) * 20), "percent recomputed at the 1/64 size");
  assert.ok(near(r.nearest_64th_percent, 72.16875));
});

test("Metric M6x1.0 at 75% uses the pitch, converting mm to in", () => {
  const r = computeTapDrillSize({ thread_standard: "metric", major_dia_in: 6, pitch_mm: 1, thread_percent: 75 });
  const Din = 6 / 25.4, tpi = 25.4 / 1; // pitch 1 mm -> 25.4 TPI
  assert.ok(near(r.tpi_effective, tpi), "effective TPI = 25.4 / pitch_mm");
  assert.ok(near(r.drill_dia_in, Din - 75 / (K * tpi)), "same % / (76.98 TPI) rule in inch units");
  // Standard M6x1.0 tap drill is 5.0 mm; the theoretical sits just above it.
  assert.ok(r.drill_dia_mm > 4.9 && r.drill_dia_mm < 5.1, "near the 5.0 mm book value");
});

test("A larger drill (lower target percent) leaves less thread", () => {
  const p75 = computeTapDrillSize({ thread_standard: "inch", major_dia_in: 0.25, tpi: 20, thread_percent: 75 });
  const p60 = computeTapDrillSize({ thread_standard: "inch", major_dia_in: 0.25, tpi: 20, thread_percent: 60 });
  assert.ok(p60.drill_dia_in > p75.drill_dia_in, "60% thread -> larger drill than 75%");
});

test("Guards: bad standard, non-positive dia/TPI, and out-of-range percent are refused", () => {
  assert.ok(computeTapDrillSize({ thread_standard: "pipe", major_dia_in: 0.25, tpi: 20 }).error, "bad standard refused");
  assert.ok(computeTapDrillSize({ thread_standard: "inch", major_dia_in: 0, tpi: 20 }).error, "zero diameter refused");
  assert.ok(computeTapDrillSize({ thread_standard: "inch", major_dia_in: 0.25, tpi: 0 }).error, "zero TPI refused");
  assert.ok(computeTapDrillSize({ thread_standard: "inch", major_dia_in: 0.25, tpi: 20, thread_percent: 0 }).error, "zero percent refused");
  assert.ok(computeTapDrillSize({ thread_standard: "inch", major_dia_in: 0.25, tpi: 20, thread_percent: 150 }).error, "percent over 100 refused");
});
