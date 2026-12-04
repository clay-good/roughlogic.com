// Gobo projected image size and keystone: value-pin (calc-stageproduction.js).
//
// computeGoboImageSize: perpendicular diameter = 2 throw tan(field/2); off-axis stretch from edge rays
//   throw sin(phi)[1/cos(a-phi)+1/cos(a+phi)]; illuminance falls by cos(incidence). Only the generic
//   sweeps drove it. Values authored from the projection geometry, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeGoboImageSize as compute } from "../../calc-stageproduction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("30 ft throw, 36 deg field, 45 deg incidence", () => {
  const r = compute({ throw_ft: 30, field_angle_deg: 36, incidence_deg: 45 });
  const phi = (36 / 2) * Math.PI / 180, a = 45 * Math.PI / 180;
  assert.ok(near(r.image_diameter_ft, 2 * 30 * Math.tan(phi)), "19.5 ft circle straight on");
  assert.ok(near(r.stretched_axis_ft, 30 * Math.sin(phi) * (1 / Math.cos(a - phi) + 1 / Math.cos(a + phi))), "30.8 ft long axis");
  assert.ok(near(r.keystone_stretch, r.stretched_axis_ft / r.image_diameter_ft), "1.581x stretch");
  assert.ok(near(r.relative_illuminance, Math.cos(a)), "0.707 relative illuminance");
  assert.ok(near(r.stops_down, -Math.log2(Math.cos(a))), "half a stop down");
});

test("Guards: far edge past 90 deg, non-positive throw", () => {
  assert.ok(compute({ throw_ft: 30, field_angle_deg: 36, incidence_deg: 80 }).error, "incidence + half field >= 90");
  assert.ok(compute({ throw_ft: 0, field_angle_deg: 36, incidence_deg: 45 }).error, "throw positive");
});
