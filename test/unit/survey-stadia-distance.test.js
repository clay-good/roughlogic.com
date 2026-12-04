// Stadia tacheometry: value-pin (calc-survey.js).
//
// computeStadiaDistance: H = K s cos^2(theta) + C cos(theta), V = K s cos(theta) sin(theta) +
//   C sin(theta); elev = station + HI + V - rod. Only the generic sweeps drove it. Values authored from
//   the stadia reduction, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeStadiaDistance as compute } from "../../calc-survey.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const D2R = Math.PI / 180;

test("K 100, s 2, theta 10 deg: H = K s cos^2, V = K s cos sin", () => {
  const t = 10 * D2R;
  const r = compute({ s_ft: 2, theta_deg: 10, k_f: 100 });
  assert.ok(near(r.h_ft, 100 * 2 * Math.cos(t) * Math.cos(t)), "H = K s cos^2(theta)");
  assert.ok(near(r.v_ft, 100 * 2 * Math.cos(t) * Math.sin(t)), "V = K s cos(theta) sin(theta)");
});

test("Level sight (theta 0): bare H = K s, no rise", () => {
  const r = compute({ s_ft: 3, theta_deg: 0, k_f: 100 });
  assert.ok(near(r.h_ft, 300), "K s");
  assert.ok(near(r.v_ft, 0), "no vertical on a level sight");
  assert.equal(r.elev_ft, null, "no elevation inputs -> null");
});

test("Elevation = station + HI + V - rod", () => {
  const t = 10 * D2R;
  const V = 100 * 2 * Math.cos(t) * Math.sin(t);
  const r = compute({ s_ft: 2, theta_deg: 10, k_f: 100, hi_ft: 5, rod_ft: 6, sta_elev: 100 });
  assert.ok(near(r.elev_ft, 100 + 5 + V - 6), "station + HI + V - rod");
});

test("Guards: non-positive interval or K, out-of-range angle", () => {
  assert.ok(compute({ s_ft: 0, theta_deg: 0, k_f: 100 }).error, "zero interval");
  assert.ok(compute({ s_ft: 2, theta_deg: 0, k_f: 0 }).error, "zero K");
  assert.ok(compute({ s_ft: 2, theta_deg: 90, k_f: 100 }).error, "theta 90 refused");
});
