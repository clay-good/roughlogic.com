// COGO forward point: value-pin (calc-survey.js).
//
// computeCogoForwardPoint: dN = d cos(az), dE = d sin(az) with the azimuth clockwise from north.
//   Only the generic sweeps drove it. Values authored from plane COGO geometry, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCogoForwardPoint as compute } from "../../calc-survey.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Azimuth 45 deg, distance 100*sqrt(2): dN = dE = 100", () => {
  const r = compute({ start_n: 5000, start_e: 5000, azimuth_deg: 45, distance_ft: 100 * Math.SQRT2 });
  assert.ok(near(r.delta_n, 100), "dN = d cos(45)");
  assert.ok(near(r.delta_e, 100), "dE = d sin(45)");
  assert.ok(near(r.end_n, 5100), "end_n = start_n + dN");
  assert.ok(near(r.end_e, 5100), "end_e = start_e + dE");
});

test("Due east (az 90): all easting, no northing", () => {
  const r = compute({ start_n: 0, start_e: 0, azimuth_deg: 90, distance_ft: 250 });
  assert.ok(near(r.delta_n, 0), "dN = d cos(90) = 0");
  assert.ok(near(r.delta_e, 250), "dE = d sin(90) = d");
});

test("Guards: blank azimuth, out-of-range azimuth, non-positive distance", () => {
  assert.ok(compute({ azimuth_deg: null, distance_ft: 100 }).error, "blank azimuth refused");
  assert.ok(compute({ azimuth_deg: 400, distance_ft: 100 }).error, "azimuth > 360 refused");
  assert.ok(compute({ azimuth_deg: 45, distance_ft: 0 }).error, "zero distance refused");
});
