// Thick-wall (Lame) cylinder stress: value-pin (calc-machining.js).
//
// computeThickWallCylinderStress is the Lame solution for a single-material tube
// under internal pressure P: hoop stress is largest at the bore,
// sigma_hoop(bore) = P(ro^2+ri^2)/(ro^2-ri^2), falls to 2P*ri^2/(ro^2-ri^2) at
// the outer wall, radial at the bore is -P, and the capped-end longitudinal is
// P*ri^2/(ro^2-ri^2). Only the generic bounds sweeps drove it; no test pinned the
// values. They are the Lame formulas (Shigley / Roark), not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeThickWallCylinderStress } from "../../calc-machining.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const base = { pressure_psi: 3000, inner_radius_in: 2, wall_thickness_in: 0.5 };
// ro = 2.5, denom = ro^2 - ri^2 = 2.25

test("Hoop stress peaks at the bore and falls at the outer wall", () => {
  const r = computeThickWallCylinderStress(base);
  assert.ok(near(r.outer_radius_in, 2.5), "ro = ri + t");
  assert.ok(near(r.hoop_bore_psi, (3000 * (2.5 * 2.5 + 2 * 2)) / (2.5 * 2.5 - 2 * 2)), "bore hoop = P(ro^2+ri^2)/denom");
  assert.ok(Math.abs(r.hoop_bore_psi - 13666.67) < 0.5, `~13,667 psi, got ${r.hoop_bore_psi}`);
  assert.ok(near(r.hoop_outer_psi, (2 * 3000 * 2 * 2) / (2.5 * 2.5 - 2 * 2)), "outer hoop = 2P ri^2/denom");
  assert.ok(Math.abs(r.hoop_outer_psi - 10666.67) < 0.5, `~10,667 psi, got ${r.hoop_outer_psi}`);
  assert.ok(r.hoop_bore_psi > r.hoop_outer_psi, "yields from the inside out");
});

test("Lame identities: bore hoop minus outer hoop = P; longitudinal = half the outer hoop; radial(bore) = -P", () => {
  const r = computeThickWallCylinderStress(base);
  assert.ok(near(r.hoop_bore_psi - r.hoop_outer_psi, 3000), "hoop(bore) - hoop(outer) = P");
  assert.ok(near(r.longitudinal_psi, r.hoop_outer_psi / 2), "longitudinal = half the outer hoop");
  assert.ok(Math.abs(r.longitudinal_psi - 5333.33) < 0.5, `~5,333 psi, got ${r.longitudinal_psi}`);
  assert.equal(r.radial_bore_psi, -3000, "radial at the bore = -P");
});

test("Thin-wall estimate P*D/(2t) runs low; Lame at D/t = 8 is about 14% higher", () => {
  const r = computeThickWallCylinderStress(base);
  assert.ok(near(r.d_over_t, (2 * 2) / 0.5), "D/t = 2 ri / t = 8");
  assert.ok(near(r.thin_wall_estimate_psi, (3000 * (2 * 2)) / (2 * 0.5)), "thin-wall = P D/(2t), D = ID");
  assert.ok(near(r.thin_wall_estimate_psi, 12000), "example thin-wall = 12,000 psi");
  const ratio = r.hoop_bore_psi / r.thin_wall_estimate_psi;
  assert.ok(ratio > 1.12 && ratio < 1.16, `Lame ~14% over thin-wall, got ${ratio}`);
});

test("Invalid inputs are refused", () => {
  assert.ok(computeThickWallCylinderStress({ ...base, pressure_psi: 0 }).error, "P <= 0");
  assert.ok(computeThickWallCylinderStress({ ...base, inner_radius_in: 0 }).error, "ri <= 0");
  assert.ok(computeThickWallCylinderStress({ ...base, wall_thickness_in: 0 }).error, "t <= 0");
});
