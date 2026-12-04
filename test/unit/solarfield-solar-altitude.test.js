// Solar altitude angle: value-pin (calc-solarfield.js).
//
// computeSolarAltitude: sin(alt) = sin(lat) sin(dec) + cos(lat) cos(dec) cos(H), declination from
//   Cooper's equation dec = 23.45 sin(360 (284 + n)/365), hour angle H = 15 x hours-from-noon. At noon
//   (H = 0) this reduces to alt = 90 - |lat - dec|. Authored from Cooper's equation and the spherical
//   relation, not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSolarAltitude as compute } from "../../calc-solarfield.js";

const near = (a, b, tol = 1e-7) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const rad = Math.PI / 180;
const cooperDec = (n) => 23.45 * Math.sin(360 * (284 + n) / 365 * rad);

test("Cooper's declination at the winter solstice (n=355) is about -23.45 deg", () => {
  const r = compute({ latitude_deg: 40, day_of_year: 355, hours_from_solar_noon: 0 });
  assert.ok(near(r.declination_deg, cooperDec(355)), "-23.44978");
  assert.ok(near(r.declination_deg, -23.44978, 1e-4));
});

test("noon altitude at 40N winter solstice reduces to 90 - |lat - dec| = 26.55 deg", () => {
  const r = compute({ latitude_deg: 40, day_of_year: 355, hours_from_solar_noon: 0 });
  const dec = cooperDec(355);
  assert.ok(near(r.altitude_deg, 90 - Math.abs(40 - dec)), "noon identity");
  assert.ok(near(r.altitude_deg, 26.55022, 1e-4));
  assert.equal(r.hour_angle_deg, 0, "H = 15 * 0");
});

test("afternoon hour angle and the full spherical formula", () => {
  const r = compute({ latitude_deg: 40, day_of_year: 355, hours_from_solar_noon: 3 });
  assert.equal(r.hour_angle_deg, 45, "15 * 3");
  const dec = cooperDec(355) * rad, lat = 40 * rad, H = 45 * rad;
  const sinAlt = Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(H);
  assert.ok(near(r.altitude_deg, Math.asin(sinAlt) / rad), "matches the published relation");
});

test("a sun below the horizon is reported, not errored", () => {
  const r = compute({ latitude_deg: 40, day_of_year: 355, hours_from_solar_noon: 9 });
  assert.equal(r.below_horizon, true, "altitude <= 0 at H = 135");
  assert.ok(r.altitude_deg <= 0);
});
