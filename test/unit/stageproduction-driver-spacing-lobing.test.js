// Driver spacing / lobing crossover ceiling (two-source interference): value-pin (calc-stageproduction.js).
//
// computeDriverSpacingLobing: ceiling = c/(2 spacing); first null where path diff = half wavelength, at
//   asin(c/(2 spacing f)). Only the generic sweeps drove it. Values authored from the interference
//   geometry, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeDriverSpacingLobing as compute } from "../../calc-stageproduction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const c = (f) => 49.03 * Math.sqrt(f + 459.67);

test("1.5 ft centers, 500 Hz test, 70 F", () => {
  const r = compute({ spacing_ft: 1.5, test_freq_hz: 500, temp_f: 70 });
  assert.ok(near(r.crossover_ceiling_hz, c(70) / (2 * 1.5)), "ceiling 376 Hz");
  assert.ok(near(r.wavelength_ft, c(70) / 500), "wavelength 2.257 ft");
  assert.ok(near(r.null_angle_deg, Math.asin(c(70) / (2 * 1.5 * 500)) * 180 / Math.PI), "null 48.8 deg off axis");
  assert.ok(near(r.max_spacing_ft, c(70) / (2 * 500)), "clean spacing 1.128 ft");
});

test("Below the ceiling there is no null anywhere", () => {
  const r = compute({ spacing_ft: 1.5, test_freq_hz: 250, temp_f: 70 });
  assert.equal(r.null_angle_deg, null, "coherent through the crossover");
});

test("Guards: non-positive spacing, frequency", () => {
  assert.ok(compute({ spacing_ft: 0, test_freq_hz: 500 }).error, "spacing positive");
  assert.ok(compute({ spacing_ft: 1.5, test_freq_hz: 0 }).error, "frequency positive");
});
