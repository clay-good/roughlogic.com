// Fresnel zone clearance: value-pin (calc-lowvoltage.js).
//
// computeFresnelZoneClearance: ITU-R P.526. r_n = 17.32 sqrt(n d1 d2 / (f_GHz D)) with d1,d2,D in
//   km (17.32 = sqrt(300)); the link is clear when >= 60% of the FIRST zone is unobstructed.
//   Only the generic sweeps drove it. Values authored from the diffraction geometry, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeFresnelZoneClearance as compute } from "../../calc-lowvoltage.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("2.4 GHz, 2.5 km each side of a midspan obstruction", () => {
  const r = compute({ frequency_ghz: 2.4, d1_km: 2.5, d2_km: 2.5, zone_number: 1 });
  assert.ok(near(r.first_zone_radius_m, 17.32 * Math.sqrt(2.5 * 2.5 / (2.4 * 5))), "12.50 m first zone");
  assert.ok(near(r.radius_m, r.first_zone_radius_m), "n=1 equals the first zone");
  assert.ok(near(r.clearance_60pct_m, 0.6 * r.first_zone_radius_m), "7.50 m is 60% clearance");
  assert.ok(near(r.total_distance_km, 5), "D = d1 + d2");
});

test("Second Fresnel zone radius is sqrt(2) times the first", () => {
  const r = compute({ frequency_ghz: 2.4, d1_km: 2.5, d2_km: 2.5, zone_number: 2 });
  const first = 17.32 * Math.sqrt(2.5 * 2.5 / (2.4 * 5));
  assert.ok(near(r.radius_m, first * Math.SQRT2), "r2 = r1 sqrt(2)");
});

test("Guards: non-positive frequency, distances", () => {
  assert.ok(compute({ frequency_ghz: 0, d1_km: 2.5, d2_km: 2.5 }).error, "frequency positive");
  assert.ok(compute({ frequency_ghz: 2.4, d1_km: 0, d2_km: 2.5 }).error, "d1 positive");
});
