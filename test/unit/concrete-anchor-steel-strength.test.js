// ACI 318 Chapter 17 anchor steel strength: value-pin (calc-concrete.js).
//
// computeConcreteAnchorSteelStrength is ACI 318 17.6.1.2 / 17.7.1.2: the
// effective (threaded) area Ase = pi/4*(da - 0.9743/n)^2 (the ASME/UNC tensile
// stress area), futa capped at min(1.9*fya, 125,000 psi), Nsa = Ase*futa,
// Vsa = (0.6 for a bolt, 1.0 for a welded stud)*Ase*futa, with phi 0.75 tension
// and 0.65 shear. Only the generic bounds sweeps drove it; no test pinned the
// values. These are the ACI Chapter 17 equations, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeConcreteAnchorSteelStrength } from "../../calc-concrete.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("5/8-11 A307 bolt: Ase = pi/4(da - 0.9743/n)^2 and the steel strengths", () => {
  const r = computeConcreteAnchorSteelStrength({ anchor_dia_in: 0.625, threads_per_in: 11, fya_psi: 36000, futa_psi: 58000 });
  const ase = Math.PI / 4 * Math.pow(0.625 - 0.9743 / 11, 2);
  assert.ok(near(r.ase_in2, ase), "Ase tensile-stress-area formula");
  assert.ok(Math.abs(r.ase_in2 - 0.226) < 0.001, `Ase ~0.226 in^2 (UNC table), got ${r.ase_in2}`);
  assert.ok(near(r.futa_used_psi, 58000), "futa 58,000 < 1.9 fya and < 125,000");
  assert.equal(r.capped, false, "futa not capped");
  assert.ok(near(r.nsa_lb, r.ase_in2 * 58000), "Nsa = Ase futa");
  assert.ok(Math.abs(r.nsa_lb - 13108) < 5, `Nsa ~13,108 lb, got ${r.nsa_lb}`);
  assert.ok(near(r.phi_nsa_lb, 0.75 * r.nsa_lb), "phi 0.75 tension");
  assert.ok(near(r.vsa_lb, 0.6 * r.ase_in2 * 58000), "Vsa = 0.6 Ase futa (bolt)");
  assert.ok(near(r.phi_vsa_lb, 0.65 * r.vsa_lb), "phi 0.65 shear");
});

test("futa is capped at the lesser of 1.9 fya and 125,000 psi", () => {
  const byYield = computeConcreteAnchorSteelStrength({ anchor_dia_in: 0.625, threads_per_in: 11, fya_psi: 30000, futa_psi: 58000 });
  assert.ok(near(byYield.futa_used_psi, 1.9 * 30000), "1.9 fya = 57,000 governs");
  assert.equal(byYield.capped, true, "flagged as capped");
  const byCeiling = computeConcreteAnchorSteelStrength({ anchor_dia_in: 1.0, threads_per_in: 8, fya_psi: 100000, futa_psi: 150000 });
  assert.ok(near(byCeiling.futa_used_psi, 125000), "125,000 psi ceiling governs");
});

test("A welded headed stud uses the full shank area and the 1.0 shear factor", () => {
  const r = computeConcreteAnchorSteelStrength({ anchor_dia_in: 0.5, threads_per_in: 0, fya_psi: 51000, futa_psi: 65000, anchor_type: "stud" });
  assert.ok(near(r.ase_in2, Math.PI / 4 * 0.5 * 0.5), "Ase = full shank (no thread deduction)");
  assert.ok(near(r.vsa_lb, 1.0 * r.ase_in2 * r.futa_used_psi), "Vsa uses 1.0, not 0.6");
});

test("Invalid inputs are refused", () => {
  assert.ok(computeConcreteAnchorSteelStrength({ anchor_dia_in: 0, threads_per_in: 11, fya_psi: 36000, futa_psi: 58000 }).error, "da <= 0");
  assert.ok(computeConcreteAnchorSteelStrength({ anchor_dia_in: 0.625, threads_per_in: 0, fya_psi: 36000, futa_psi: 58000 }).error, "bolt without threads");
  assert.ok(computeConcreteAnchorSteelStrength({ anchor_dia_in: 0.625, threads_per_in: 11, fya_psi: 36000, futa_psi: 58000, anchor_type: "weld" }).error, "bad type");
  assert.ok(computeConcreteAnchorSteelStrength({ anchor_dia_in: 0.05, threads_per_in: 11, fya_psi: 36000, futa_psi: 58000 }).error, "thread pitch larger than diameter");
});
