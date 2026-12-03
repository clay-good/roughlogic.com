// UV dose: value-pin (calc-water.js).
//
// computeUvDose: UV dose = intensity x exposure time (mW.s/cm^2 = mJ/cm^2); it meets a target (a common
//   validated 40 mJ/cm^2) when the delivered dose reaches it, and the margin is delivered - target.
//   Only the generic sweeps drove it. The product and the margin are authored here from the relation,
//   not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeUvDose } from "../../calc-water.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("10 mW/cm^2 for 5 s -> 50 mJ/cm^2, meets the 40 target with a 10 margin", () => {
  const r = computeUvDose({ intensity_mw_cm2: 10, exposure_time_s: 5, target_dose_mj_cm2: 40 });
  assert.ok(near(r.dose_mj_cm2, 50), "10 x 5");
  assert.ok(r.meets && near(r.margin, 10), "50 - 40");
});

test("A short dose does not meet the target", () => {
  const r = computeUvDose({ intensity_mw_cm2: 5, exposure_time_s: 6, target_dose_mj_cm2: 40 });
  assert.ok(near(r.dose_mj_cm2, 30), "5 x 6");
  assert.ok(!r.meets && near(r.margin, -10), "30 - 40");
});

test("Guards: non-positive intensity, time, target", () => {
  assert.ok(computeUvDose({ intensity_mw_cm2: 0, exposure_time_s: 5 }).error, "zero intensity refused");
  assert.ok(computeUvDose({ intensity_mw_cm2: 10, exposure_time_s: 0 }).error, "zero time refused");
  assert.ok(computeUvDose({ intensity_mw_cm2: 10, exposure_time_s: 5, target_dose_mj_cm2: 0 }).error, "zero target refused");
});
