// Window overhang shading (profile-angle method): value-pin (calc-hvacsystems.js).
//
// computeWindowOverhangShade: profile angle = atan(tan(altitude)/cos(surface-solar azimuth)); shade line =
//   projection * tan(profile); shaded glass = clamp(shade line - gap, 0, height); sunlit fraction =
//   (height - shaded)/height. Only the generic sweeps drove it. Values authored from the shading geometry,
//   not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeWindowOverhangShade as compute } from "../../calc-hvacsystems.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const D2R = Math.PI / 180;

test("24 in overhang, 6 in gap, 48 in glass; summer altitude 70 deg straight on -> fully shaded", () => {
  const r = compute({ projection_in: 24, gap_in: 6, glass_height_in: 48, solar_altitude_deg: 70, surface_solar_azimuth_deg: 0 });
  assert.ok(near(r.profile_angle_deg, Math.atan(Math.tan(70 * D2R) / Math.cos(0)) / D2R), "profile = altitude straight on");
  assert.ok(near(r.shade_line_in, 24 * Math.tan(70 * D2R)), "projection x tan(profile)");
  assert.ok(near(r.sunlit_fraction, 0), "shade line past the glass -> fully shaded");
  assert.equal(r.fully_shaded, true);
});

test("Same overhang, winter altitude 30 deg -> 84% of the glass sunlit", () => {
  const r = compute({ projection_in: 24, gap_in: 6, glass_height_in: 48, solar_altitude_deg: 30, surface_solar_azimuth_deg: 0 });
  const shadeLine = 24 * Math.tan(30 * D2R), shaded = Math.min(Math.max(shadeLine - 6, 0), 48);
  assert.ok(near(r.sunlit_fraction, (48 - shaded) / 48), "~0.836");
  assert.ok(Math.abs(r.sunlit_fraction - 0.836) < 0.01, "84% sunlit in winter");
});

test("No direct beam when the sun is behind the wall plane", () => {
  const r = compute({ projection_in: 24, gap_in: 6, glass_height_in: 48, solar_altitude_deg: 30, surface_solar_azimuth_deg: 120 });
  assert.equal(r.direct_sun, false);
  assert.equal(r.sunlit_fraction, 0);
});

test("Guards: non-positive glass height, out-of-range altitude", () => {
  assert.ok(compute({ projection_in: 24, gap_in: 6, glass_height_in: 0, solar_altitude_deg: 30 }).error, "zero glass");
  assert.ok(compute({ projection_in: 24, gap_in: 6, glass_height_in: 48, solar_altitude_deg: 120 }).error, "altitude > 90");
});
