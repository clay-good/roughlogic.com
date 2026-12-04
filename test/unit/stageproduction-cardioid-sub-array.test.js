// End-fire / cardioid subwoofer array (quarter-wavelength spacing): value-pin (calc-stageproduction.js).
//
// computeCardioidSubArray: delay/element = spacing/c x1000; deepest rejection at c/(4 spacing); the
//   wavelength there is 4x the spacing. Only the generic sweeps drove it. Values authored from the
//   quarter-wave relation, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCardioidSubArray as compute } from "../../calc-stageproduction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const c = (f) => 49.03 * Math.sqrt(f + 459.67);

test("4 elements on 3 ft centers, 70 F, 60 Hz target", () => {
  const r = compute({ spacing_ft: 3.0, elements: 4, temp_f: 70, target_freq_hz: 60 });
  assert.ok(near(r.delay_per_element_ms, 3 / c(70) * 1000), "2.659 ms per element");
  assert.ok(near(r.optimum_freq_hz, c(70) / (4 * 3)), "deepest rejection 94.0 Hz");
  assert.ok(near(r.wavelength_ft, 12), "wavelength = 4 x spacing = 12 ft");
  assert.ok(near(r.total_delay_ms, 3 / c(70) * 1000 * 3), "last element 7.98 ms");
  assert.ok(near(r.array_depth_ft, 9), "3 spacings of deck depth");
  assert.ok(near(r.spacing_for_target_ft, c(70) / (4 * 60)), "60 Hz wants 4.70 ft");
});

test("Guards: fractional element count, single element", () => {
  assert.ok(compute({ spacing_ft: 3, elements: 3.5, temp_f: 70 }).error, "whole elements");
  assert.ok(compute({ spacing_ft: 3, elements: 1, temp_f: 70 }).error, "need at least 2");
});
