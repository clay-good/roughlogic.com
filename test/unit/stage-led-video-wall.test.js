// LED video wall size, pixels, power and weight: value-pin (calc-stage.js).
//
// computeLedVideoWall: size = cabinet pixels x pitch (mm), converted at 304.8 mm/ft; total pixels = (cab_w
//   x cols)(cab_h x rows); peak power = cab watts x cabinets; average power = peak x power factor; minimum
//   viewing distance ~ 1 m per 1 mm of pitch (pitch_mm / 0.3048 ft). Only the generic sweeps drove it. The
//   geometry is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeLedVideoWall as compute } from "../../calc-stage.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("168x168 px cabinets, 2.6 mm pitch, 10x6 -> 1.69 Mpx, 14.33 x 8.60 ft, 8.53 ft min view", () => {
  const r = compute({ cab_w_px: 168, cab_h_px: 168, pixel_pitch_mm: 2.6, cols: 10, rows: 6, cab_weight_lb: 18, cab_max_watts: 200, avg_power_factor: 0.35 });
  assert.equal(r.total_w_px, 168 * 10, "1680 px wide");
  assert.equal(r.total_h_px, 168 * 6, "1008 px tall");
  assert.equal(r.total_pixels, 1680 * 1008, "1,693,440 pixels");
  assert.equal(r.cabinets, 60, "10 x 6 cabinets");
  assert.ok(near(r.width_ft, 168 * 2.6 * 10 / 304.8), "cab px x pitch x cols / 304.8");
  assert.ok(near(r.height_ft, 168 * 2.6 * 6 / 304.8), "height likewise");
  assert.ok(near(r.min_view_ft, 2.6 / 0.3048), "~1 m per mm of pitch");
  assert.ok(near(r.width_ft, 14.3307, 1e-4), "~14.3 ft wide");
});

test("Weight and power scale with the cabinet count", () => {
  const r = compute({ cab_w_px: 168, cab_h_px: 168, pixel_pitch_mm: 2.6, cols: 10, rows: 6, cab_weight_lb: 18, cab_max_watts: 200, avg_power_factor: 0.35 });
  assert.ok(near(r.total_weight, 18 * 60), "per-cabinet weight x 60");
  assert.ok(near(r.peak_power_w, 200 * 60), "peak = watts x cabinets");
  assert.ok(near(r.avg_power_w, 200 * 60 * 0.35), "average = peak x power factor");
});

test("Blank weight and watts -> null totals (not zero)", () => {
  const r = compute({ cab_w_px: 168, cab_h_px: 168, pixel_pitch_mm: 2.6, cols: 10, rows: 6, cab_weight_lb: 0, cab_max_watts: 0 });
  assert.equal(r.total_weight, null, "no weight entered -> null");
  assert.equal(r.peak_power_w, null, "no watts entered -> null");
  assert.equal(r.avg_power_w, null, "no peak -> null average");
});

test("Guards: non-integer / non-positive counts, power factor out of (0,1]", () => {
  assert.ok(compute({ cab_w_px: 168.5, cab_h_px: 168, pixel_pitch_mm: 2.6, cols: 10, rows: 6 }).error, "fractional pixel count refused");
  assert.ok(compute({ cab_w_px: 168, cab_h_px: 168, pixel_pitch_mm: 0, cols: 10, rows: 6 }).error, "zero pitch refused");
  assert.ok(compute({ cab_w_px: 168, cab_h_px: 168, pixel_pitch_mm: 2.6, cols: 10, rows: 6, avg_power_factor: 1.5 }).error, "power factor > 1 refused");
});
