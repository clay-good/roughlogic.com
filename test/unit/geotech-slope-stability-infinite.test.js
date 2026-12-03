// Infinite-slope stability factor of safety: value-pin (calc-geotech.js).
//
// computeSlopeStabilityInfinite: FS = (c' + gamma H cos^2 beta tan phi') / (gamma H sin beta cos beta);
//   for a cohesionless soil (c' = 0) it collapses to tan phi'/tan beta, depth- and weight-independent.
//   Only the generic sweeps drove it. The infinite-slope relation is authored here (Das / NAVFAC), not
//   read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSlopeStabilityInfinite as compute } from "../../calc-geotech.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const d2r = (d) => d * Math.PI / 180;

test("beta 25, phi 30, c 200, gamma 120, H 8 -> driving 367.7, resisting 655.3, FS 1.78 (holds)", () => {
  const r = compute({ beta_deg: 25, phi_deg: 30, c_psf: 200, gamma_pcf: 120, h_ft: 8 });
  assert.ok(near(r.driving_psf, 120 * 8 * Math.sin(d2r(25)) * Math.cos(d2r(25))), "gamma H sin b cos b");
  assert.ok(near(r.resisting_psf, 200 + 120 * 8 * Math.cos(d2r(25)) ** 2 * Math.tan(d2r(30))), "c + gamma H cos^2 b tan phi");
  assert.ok(near(r.fs_slope, r.resisting_psf / r.driving_psf), "resisting / driving");
  assert.ok(near(r.fs_slope, 1.78216, 1e-4), "FS ~1.78");
  assert.ok(/holds/.test(r.verdict), "at or above 1.5");
});

test("A cohesionless slope reduces to tan phi / tan beta, independent of depth and weight", () => {
  const a = compute({ beta_deg: 25, phi_deg: 30, c_psf: 0, gamma_pcf: 120, h_ft: 8 });
  const b = compute({ beta_deg: 25, phi_deg: 30, c_psf: 0, gamma_pcf: 140, h_ft: 20 });
  assert.ok(near(a.fs_slope, Math.tan(d2r(30)) / Math.tan(d2r(25))), "tan phi / tan beta");
  assert.ok(near(a.fs_slope, b.fs_slope), "independent of gamma and H when c = 0");
});

test("Guards: slope angle out of (0,90), negative cohesion, non-positive gamma/H", () => {
  assert.ok(compute({ beta_deg: 0, phi_deg: 30, c_psf: 200, gamma_pcf: 120, h_ft: 8 }).error, "beta 0 refused");
  assert.ok(compute({ beta_deg: 25, phi_deg: 30, c_psf: -1, gamma_pcf: 120, h_ft: 8 }).error, "negative cohesion refused");
  assert.ok(compute({ beta_deg: 25, phi_deg: 30, c_psf: 200, gamma_pcf: 120, h_ft: 0 }).error, "zero depth refused");
});
