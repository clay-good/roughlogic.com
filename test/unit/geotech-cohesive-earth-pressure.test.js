// Rankine earth pressure on a cohesive backfill: value-pin (calc-geotech.js).
//
// computeCohesiveEarthPressure: sigma_a(z) = Ka (gamma z + q) - 2 c sqrt(Ka); cohesion cuts a constant
//   2 c sqrt(Ka) off at every depth, so the top goes into tension and cracks to depth zc = (2 c sqrt(Ka)
//   - Ka q)/(Ka gamma); the critical unsupported height Hc = 4 c / (gamma sqrt(Ka)) = 2 zc. Only the
//   generic sweeps drove it. The cohesion-reduced Rankine field is authored here (Das / NAVFAC), not read
//   from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCohesiveEarthPressure as compute } from "../../calc-geotech.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("phi 20, c 300, gamma 115, H 20 -> Ka 0.4903, sigma_top -420.1, sigma_base 707.5, zc 7.45 ft", () => {
  const r = compute({ phi: 20, c_psf: 300, gamma: 115, h_ft: 20, q: 0 });
  const ka = (1 - Math.sin(20 * Math.PI / 180)) / (1 + Math.sin(20 * Math.PI / 180));
  const rka = Math.sqrt(ka);
  assert.ok(near(r.ka, ka), "(1-sin20)/(1+sin20)");
  assert.ok(near(r.ka, 0.490291, 1e-5), "Ka = 0.4903");
  assert.ok(near(r.sigma_top, ka * 0 - 2 * 300 * rka), "Ka q - 2 c sqrt(Ka) = -420.1 psf");
  assert.ok(near(r.sigma_base, ka * (115 * 20) - 2 * 300 * rka), "707.5 psf");
  assert.ok(near(r.z_c_ft, (2 * 300 * rka) / (ka * 115)), "zc = 2 c sqrt(Ka)/(Ka gamma) = 7.45 ft");
});

test("Critical height Hc = 4c/(gamma sqrt(Ka)) = 2 zc; a water-filled crack adds hydrostatic", () => {
  const r = compute({ phi: 20, c_psf: 300, gamma: 115, h_ft: 20, q: 0 });
  const rka = Math.sqrt(r.ka);
  assert.ok(near(r.h_crit_ft, 4 * 300 / (115 * rka)), "4c/(gamma sqrt(Ka))");
  assert.ok(near(r.h_crit_ft, 2 * r.z_c_ft), "Hc = 2 zc at zero surcharge");
  assert.ok(near(r.pw_crack, 0.5 * 62.4 * r.z_c_ft * r.z_c_ft), "hydrostatic over the crack depth");
  assert.ok(near(r.pa_plus_water, r.pa_cracked + r.pw_crack), "cracked thrust + water");
});

test("Guards: cohesionless backfill rejected, phi 0 allowed (undrained clay), non-positive gamma/H", () => {
  assert.ok(compute({ phi: 20, c_psf: 0, gamma: 115, h_ft: 20 }).error, "zero cohesion refused");
  assert.ok(!compute({ phi: 0, c_psf: 300, gamma: 115, h_ft: 20 }).error, "phi 0 is the undrained case");
  assert.ok(compute({ phi: 20, c_psf: 300, gamma: 0, h_ft: 20 }).error, "zero gamma refused");
});
