// Solar azimuth angle: value-pin (calc-solarfield.js).
//
// computeSolarAzimuth: azimuth-from-south gamma = atan2(cos(dec) sin(H), cos(H) cos(dec) sin(lat) -
//   sin(dec) cos(lat)); compass bearing = (180 + gamma) mod 360 (deg clockwise from true north).
//   Declination from Cooper's equation, H = 15 x hours-from-noon. At noon north of the Tropic of Cancer
//   the sun bears due south (180). Authored from the published azimuth relation, not the code. Only the
//   generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSolarAzimuth as compute } from "../../calc-solarfield.js";

const near = (a, b, tol = 1e-7) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const rad = Math.PI / 180;
const cooperDec = (n) => 23.45 * Math.sin(360 * (284 + n) / 365 * rad);

test("noon at 40N bears due south (180 deg, compass S)", () => {
  const r = compute({ latitude_deg: 40, day_of_year: 172, hours_from_solar_noon: 0 });
  assert.ok(near(r.azimuth_deg, 180), "H = 0 -> atan2(0, +) = 0 -> 180");
  assert.equal(r.compass, "S");
});

test("morning bears east of south (bearing < 180)", () => {
  const r = compute({ latitude_deg: 40, day_of_year: 172, hours_from_solar_noon: -4 });
  assert.equal(r.hour_angle_deg, -60, "15 * -4");
  const dec = cooperDec(172) * rad, phi = 40 * rad, H = -60 * rad;
  const gamma = Math.atan2(Math.cos(dec) * Math.sin(H), Math.cos(H) * Math.cos(dec) * Math.sin(phi) - Math.sin(dec) * Math.cos(phi));
  let az = (180 + gamma / rad) % 360; if (az < 0) az += 360;
  assert.ok(near(r.azimuth_deg, az), "matches the published relation");
  assert.ok(near(r.azimuth_deg, 89.27931, 1e-4), "summer sunrise sun well north of east");
  assert.ok(r.azimuth_deg < 180, "east of south in the morning");
});

test("afternoon bears west of south (bearing > 180)", () => {
  const r = compute({ latitude_deg: 40, day_of_year: 172, hours_from_solar_noon: 4 });
  assert.equal(r.hour_angle_deg, 60);
  assert.ok(r.azimuth_deg > 180, "west of south after noon");
});
