// Point illuminance (IES point method): value-pin (calc-elecdesign.js).
//
// computePointIlluminance: E = I cos(angle)/d^2 with d = h/cos(angle), so E = I cos^3(angle)/h^2; lux = fc x
//   10.7639. Only the generic sweeps drove it. The inverse-square + cosine law is authored here, not read
//   from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computePointIlluminance as compute } from "../../calc-elecdesign.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const FT = 1 / (0.3048 * 0.3048);

test("10,000 cd, 14.142 ft mount, nadir -> 50 fc, 538.2 lux", () => {
  const h = Math.sqrt(200);
  const r = compute({ intensity_cd: 10000, mount_height_ft: h, angle_deg: 0 });
  assert.ok(near(r.distance_ft, h / 1), "slant distance = h/cos");
  assert.ok(near(r.e_fc, 10000 * 1 / (h * h)), "I cos^3/h^2 = 50 fc");
  assert.ok(near(r.e_lux, r.e_fc * FT), "lux = fc x 10.764");
  assert.ok(near(r.e_fc, 50, 1e-9), "pinned 50 fc");
});

test("Off-nadir falls as cos^3 (a 30 deg point gets ~65% of the nadir illuminance)", () => {
  const h = 14;
  const nadir = compute({ intensity_cd: 10000, mount_height_ft: h, angle_deg: 0 }).e_fc;
  const off = compute({ intensity_cd: 10000, mount_height_ft: h, angle_deg: 30 }).e_fc;
  const c = Math.cos(30 * Math.PI / 180);
  assert.ok(near(off / nadir, c ** 3), "ratio = cos^3(30) = 0.6495");
});

test("Guards: non-positive cd/height, angle out of [0,90)", () => {
  assert.ok(compute({ intensity_cd: 0, mount_height_ft: 14 }).error, "zero cd refused");
  assert.ok(compute({ intensity_cd: 10000, mount_height_ft: 0 }).error, "zero height refused");
  assert.ok(compute({ intensity_cd: 10000, mount_height_ft: 14, angle_deg: 95 }).error, "95 deg refused");
});
