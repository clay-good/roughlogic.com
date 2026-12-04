// COGO inverse: value-pin (calc-survey.js).
//
// computeCogoInverseLocate: distance = sqrt(dN^2 + dE^2), azimuth = atan2(dE, dN) clockwise from north
//   (0-360). Only the generic sweeps drove it. Values authored from plane COGO geometry, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCogoInverseLocate as compute } from "../../calc-survey.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("NE diagonal: distance 100*sqrt(2), azimuth 45 deg", () => {
  const r = compute({ start_n: 5000, start_e: 5000, end_n: 5100, end_e: 5100 });
  assert.ok(near(r.distance_ft, Math.hypot(100, 100)), "sqrt(dN^2 + dE^2)");
  assert.ok(near(r.azimuth_deg, 45), "atan2(dE, dN) = 45");
  assert.ok(near(r.delta_n, 100));
  assert.ok(near(r.delta_e, 100));
});

test("Due west resolves to azimuth 270, not -90", () => {
  const r = compute({ start_n: 5000, start_e: 5000, end_n: 5000, end_e: 4900 });
  assert.ok(near(r.azimuth_deg, 270), "negative atan2 wrapped to 0-360");
  assert.ok(near(r.distance_ft, 100));
});

test("Identical points have no bearing", () => {
  assert.ok(compute({ start_n: 1, start_e: 1, end_n: 1, end_e: 1 }).error);
});
