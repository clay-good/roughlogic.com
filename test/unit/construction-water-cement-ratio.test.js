// Water-cementitious ratio (ACI 318): value-pin (calc-construction.js).
//
// computeWaterCementRatio divides the mixing water by the TOTAL cementitious
// mass (cement + every SCM), and checks it against the ACI 318 Table 19.3.2.1
// exposure-class cap (F1 0.55, W/S1 0.50, F2/S2-S3 0.45, F3/C2 0.40). Only the
// generic sweeps drove it. The caps and the total-cementitious denominator are
// the ACI 318 values, authored here from the standard, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeWaterCementRatio } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("w/cm uses the total cementitious (cement + SCM): 282/(470+94) = 0.50", () => {
  const r = computeWaterCementRatio({ water_lb: 282, cement_lb: 470, scm_lb: 94, exposure_class: "f2_s2" });
  assert.ok(near(r.cementitious_lb, 470 + 94), "cementitious = cement + SCM");
  assert.ok(near(r.wcm, 282 / 564), "w/cm = water / cementitious");
  assert.ok(near(r.wcm, 0.5), "0.50");
  assert.ok(near(r.scm_fraction, 94 / 564), "SCM fraction of cementitious");
  assert.ok(near(r.cap, 0.45), "F2/S2 cap = 0.45");
  assert.equal(r.passes, false, "0.50 exceeds the 0.45 durability cap");
});

test("The SCM counts in the denominator, lowering the ratio", () => {
  const withScm = computeWaterCementRatio({ water_lb: 282, cement_lb: 470, scm_lb: 94, exposure_class: "none" });
  const cementOnly = computeWaterCementRatio({ water_lb: 282, cement_lb: 470, scm_lb: 0, exposure_class: "none" });
  assert.ok(withScm.wcm < cementOnly.wcm, "adding SCM lowers w/cm");
  assert.ok(near(cementOnly.wcm, 282 / 470), "cement-only = 0.60");
  assert.ok(near(cementOnly.wcm, 0.6), "0.60");
});

test("ACI 318 Table 19.3.2.1 exposure caps", () => {
  const cap = (cls) => computeWaterCementRatio({ water_lb: 200, cement_lb: 500, exposure_class: cls }).cap;
  assert.equal(cap("none"), null, "no durability cap");
  assert.ok(near(cap("f1"), 0.55), "F1 = 0.55");
  assert.ok(near(cap("w_s1"), 0.50), "W/S1 = 0.50");
  assert.ok(near(cap("f2_s2"), 0.45), "F2/S2-S3 = 0.45");
  assert.ok(near(cap("f3_c2"), 0.40), "F3/C2 = 0.40");
});

test("Passes is at or under the cap, and null when there is no cap", () => {
  // 0.40 cap, w/cm exactly 0.40 -> passes.
  const atCap = computeWaterCementRatio({ water_lb: 200, cement_lb: 500, scm_lb: 0, exposure_class: "f3_c2" });
  assert.ok(near(atCap.wcm, 0.4), "w/cm = 0.40");
  assert.equal(atCap.passes, true, "exactly at the 0.40 cap passes");
  const over = computeWaterCementRatio({ water_lb: 205, cement_lb: 500, scm_lb: 0, exposure_class: "f3_c2" });
  assert.equal(over.passes, false, "0.41 fails the 0.40 cap");
  const noCap = computeWaterCementRatio({ water_lb: 300, cement_lb: 500, scm_lb: 0, exposure_class: "none" });
  assert.equal(noCap.passes, null, "no cap -> no pass/fail verdict");
});

test("A bad exposure class and non-positive inputs are refused", () => {
  assert.ok(computeWaterCementRatio({ water_lb: 282, cement_lb: 470, exposure_class: "x9" }).error, "bad exposure refused");
  assert.ok(computeWaterCementRatio({ water_lb: 0, cement_lb: 470, exposure_class: "none" }).error, "zero water refused");
  assert.ok(computeWaterCementRatio({ water_lb: 282, cement_lb: 0, exposure_class: "none" }).error, "zero cement refused");
  assert.ok(computeWaterCementRatio({ water_lb: 282, cement_lb: 470, scm_lb: -5, exposure_class: "none" }).error, "negative SCM refused");
});
