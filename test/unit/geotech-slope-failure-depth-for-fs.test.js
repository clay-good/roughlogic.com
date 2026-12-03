// Critical failure-plane depth for a target FS (infinite-slope inverse): value-pin (calc-geotech.js).
//
// computeSlopeFailureDepthForFs: H = c' / (gamma cos beta (FS sin beta - cos beta tan phi')), the inverse
//   of the infinite-slope FS; FS falls with depth toward the cohesionless limit tan phi'/tan beta, so a
//   target below that limit has no critical depth. Only the generic sweeps drove it. The inverse is
//   authored here (Das / NAVFAC) and checked against the forward FS, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSlopeFailureDepthForFs as compute, computeSlopeStabilityInfinite as forward } from "../../calc-geotech.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const d2r = (d) => d * Math.PI / 180;

test("beta 25, phi 30, c 200, gamma 120, FS 1.5 -> critical depth 16.6 ft; deep limit 1.24", () => {
  const r = compute({ beta_deg: 25, phi_deg: 30, c_psf: 200, gamma_pcf: 120, target_fs: 1.5 });
  const denom = 120 * Math.cos(d2r(25)) * (1.5 * Math.sin(d2r(25)) - Math.cos(d2r(25)) * Math.tan(d2r(30)));
  assert.ok(near(r.critical_depth_ft, 200 / denom), "c / (gamma cos b (FS sin b - cos b tan phi))");
  assert.ok(near(r.critical_depth_ft, 16.624, 1e-2), "~16.6 ft");
  assert.ok(near(r.deep_fs_limit, Math.tan(d2r(30)) / Math.tan(d2r(25))), "tan phi / tan beta = 1.24");
});

test("At the critical depth the forward FS equals the target (round-trip)", () => {
  const r = compute({ beta_deg: 25, phi_deg: 30, c_psf: 200, gamma_pcf: 120, target_fs: 1.5 });
  const back = forward({ beta_deg: 25, phi_deg: 30, c_psf: 200, gamma_pcf: 120, h_ft: r.critical_depth_ft });
  assert.ok(near(back.fs_slope, 1.5, 1e-6), "FS = 1.5 at the critical depth");
});

test("Guards: a target FS at or below the deep limit has no critical depth; cohesionless refused", () => {
  assert.ok(compute({ beta_deg: 25, phi_deg: 30, c_psf: 200, gamma_pcf: 120, target_fs: 1.2 }).error, "target below tan phi/tan beta refused");
  assert.ok(compute({ beta_deg: 25, phi_deg: 30, c_psf: 0, gamma_pcf: 120, target_fs: 1.5 }).error, "cohesionless refused");
});
