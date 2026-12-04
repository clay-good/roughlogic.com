// EDM slope-distance reduction: value-pin (calc-survey.js).
//
// computeEdmSlopeReduction: zenith mode H = S sin(z), V = S cos(z); vertical mode H = S cos(t),
//   V = S sin(t); elev diff = V + HI - HR. Only the generic sweeps drove it. Values authored from the
//   right-triangle reduction, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeEdmSlopeReduction as compute } from "../../calc-survey.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const D2R = Math.PI / 180;

test("Zenith 60 deg, S 100: H = S sin(z), V = S cos(z), elev diff adds HI minus HR", () => {
  const r = compute({ angle_mode: "zenith", slope_distance_ft: 100, angle_deg: 60, hi_ft: 5, hr_ft: 6 });
  assert.ok(near(r.horizontal_ft, 100 * Math.sin(60 * D2R)), "H = S sin(zenith)");
  assert.ok(near(r.vertical_ft, 100 * Math.cos(60 * D2R)), "V = S cos(zenith)");
  assert.ok(near(r.elev_diff_ft, 100 * Math.cos(60 * D2R) + 5 - 6), "V + HI - HR");
});

test("Vertical mode swaps sin/cos: angle from horizontal", () => {
  const r = compute({ angle_mode: "vertical", slope_distance_ft: 100, angle_deg: 30 });
  assert.ok(near(r.horizontal_ft, 100 * Math.cos(30 * D2R)), "H = S cos(vertical)");
  assert.ok(near(r.vertical_ft, 100 * Math.sin(30 * D2R)), "V = S sin(vertical)");
});

test("A level zenith (90) is all horizontal, no rise", () => {
  const r = compute({ angle_mode: "zenith", slope_distance_ft: 100, angle_deg: 90 });
  assert.ok(near(r.horizontal_ft, 100), "H = S at zenith 90");
  assert.ok(near(r.vertical_ft, 0), "V = 0 at zenith 90");
});

test("Guards: non-positive S, out-of-range angle, bad mode", () => {
  assert.ok(compute({ angle_mode: "zenith", slope_distance_ft: 0, angle_deg: 90 }).error, "zero S");
  assert.ok(compute({ angle_mode: "zenith", slope_distance_ft: 100, angle_deg: 200 }).error, "zenith > 180");
  assert.ok(compute({ angle_mode: "sideways", slope_distance_ft: 100, angle_deg: 90 }).error, "bad mode");
});
