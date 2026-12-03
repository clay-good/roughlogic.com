// Mononobe-Okabe seismic earth pressure: value-pin (calc-geotech.js).
//
// computeSeismicEarthPressure: Coulomb's wedge with a pseudo-static inertia angle psi = atan(kh/(1-kv));
//   Pae = 0.5 Kae gamma H^2 (1 - kv). Setting kh = kv = 0 reduces Kae exactly to the static Coulomb Ka.
//   The Seed-Whitman dynamic increment is 0.375 kh gamma H^2. Only the generic sweeps drove it. The
//   inertia angle, the reduction identity, and the Seed-Whitman term are authored here (NAVFAC DM-7.02 /
//   Kramer), not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSeismicEarthPressure as compute } from "../../calc-geotech.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const d2r = (d) => d * Math.PI / 180;

test("kh = kv = 0 reduces Kae exactly to the static Coulomb Ka (the tile's own check)", () => {
  const r = compute({ phi: 35, delta: 17.5, theta: 0, alpha: 0, gamma: 120, h_ft: 12, kh: 0, kv: 0 });
  assert.ok(near(r.psi_deg, 0), "no inertia angle");
  assert.ok(near(r.kae, r.ka_static), "Kae -> static Coulomb Ka");
  assert.ok(near(r.ka_static, 0.246123, 1e-5), "Coulomb Ka for phi 35, delta 17.5");
});

test("A seismic coefficient raises the thrust; psi = atan(kh/(1-kv)); Seed-Whitman increment", () => {
  const r = compute({ phi: 35, delta: 17.5, theta: 0, alpha: 0, gamma: 120, h_ft: 12, kh: 0.15, kv: 0 });
  assert.ok(near(r.psi_deg, Math.atan(0.15 / 1) * 180 / Math.PI), "atan(kh/(1-kv)) = 8.53 deg");
  assert.ok(r.kae > r.ka_static, "seismic Kae exceeds static");
  assert.ok(r.pae > r.pa_static, "seismic thrust exceeds static");
  assert.ok(near(r.sw_increment, 0.375 * 0.15 * 120 * 144), "0.375 kh gamma H^2 = 972 lb/ft");
  assert.ok(near(r.pae, 0.5 * r.kae * 120 * 144 * (1 - 0)), "0.5 Kae gamma H^2 (1-kv)");
});

test("Guards: kh >= 1, phi out of range, and a seismic wedge that cannot exist", () => {
  assert.ok(compute({ phi: 35, delta: 17.5, gamma: 120, h_ft: 12, kh: 1 }).error, "kh = 1 refused");
  assert.ok(compute({ phi: 50, delta: 17.5, gamma: 120, h_ft: 12, kh: 0.15 }).error, "phi 50 refused");
  assert.ok(compute({ phi: 20, delta: 10, gamma: 120, h_ft: 12, kh: 0.6, kv: 0 }).error, "phi - psi - alpha < 0 refused");
});
