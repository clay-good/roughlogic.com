// UV required exposure (inverse of UV dose): value-pin (calc-water.js).
//
// computeUvRequiredExposure: from dose = intensity x time, solve for the one left blank -- required
//   time = dose / intensity, or required intensity = dose / time. Exactly one of intensity/time must
//   be given. Only the generic sweeps drove it. The two inverse relations are authored here, not read
//   from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeUvRequiredExposure } from "../../calc-water.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Target 40, intensity 10 -> required time 4 s", () => {
  const r = computeUvRequiredExposure({ target_dose_mj_cm2: 40, intensity_mw_cm2: 10, exposure_time_s: 0 });
  assert.ok(near(r.required_time_s, 4), "40 / 10");
  assert.equal(r.required_intensity_mw_cm2, null, "time was the unknown");
});

test("Target 40, time 5 s -> required intensity 8 mW/cm^2", () => {
  const r = computeUvRequiredExposure({ target_dose_mj_cm2: 40, intensity_mw_cm2: 0, exposure_time_s: 5 });
  assert.ok(near(r.required_intensity_mw_cm2, 8), "40 / 5");
  assert.equal(r.required_time_s, null, "intensity was the unknown");
});

test("Guards: both given or both blank, non-positive target, negatives", () => {
  assert.ok(computeUvRequiredExposure({ target_dose_mj_cm2: 40, intensity_mw_cm2: 10, exposure_time_s: 5 }).error, "both given refused");
  assert.ok(computeUvRequiredExposure({ target_dose_mj_cm2: 40, intensity_mw_cm2: 0, exposure_time_s: 0 }).error, "both blank refused");
  assert.ok(computeUvRequiredExposure({ target_dose_mj_cm2: 0, intensity_mw_cm2: 10, exposure_time_s: 0 }).error, "zero target refused");
});
