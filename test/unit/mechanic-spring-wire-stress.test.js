// Helical compression spring wire stress, solid height, and buckling: value-pin (calc-mechanic.js).
//
// computeSpringWireStress is the Machinery's Handbook / Shigley formulation:
//   C = D/d ; Wahl Kw = (4C-1)/(4C-4) + 0.615/C
//   tau_uncorrected = 8 F D / (pi d^3) ; tau = Kw x tau_uncorrected
//   solid height = Nt d (ground) or (Nt+1) d (unground) ; slenderness = L0/D, limit 5.26
// Only the generic sweeps drove it. The Wahl factor, the torsional-stress form, the end-condition
// solid heights, and the 5.26 buckling limit are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSpringWireStress } from "../../calc-mechanic.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("0.080 wire, 0.75 coil, 5 lb, 10 total coils, 2 in free, squared-ground", () => {
  const d = 0.080, D = 0.75, F = 5, Nt = 10, L0 = 2.0;
  const r = computeSpringWireStress({ wire_diameter_in: d, mean_coil_diameter_in: D, force_lb: F, total_coils: Nt, free_length_in: L0, end_type: "squared-ground" });
  const C = D / d;
  assert.ok(near(r.spring_index, C), "C = D/d = 9.375");
  assert.ok(near(r.wahl_factor, (4 * C - 1) / (4 * C - 4) + 0.615 / C), "Wahl Kw");
  assert.ok(near(r.wahl_factor, 1.1551522388059703));
  assert.ok(near(r.tau_uncorrected_psi, 8 * F * D / (Math.PI * Math.pow(d, 3))), "tau_unc = 8 F D / (pi d^3)");
  assert.ok(near(r.tau_uncorrected_psi, 18650.96989358148));
  assert.ok(near(r.tau_psi, r.wahl_factor * r.tau_uncorrected_psi), "tau = Kw x tau_unc");
  assert.ok(near(r.tau_psi, 21544.709628473396));
  assert.ok(near(r.solid_height_in, Nt * d), "ground ends close to Nt d = 0.8 in");
  assert.ok(near(r.max_deflection_in, L0 - Nt * d), "travel to solid");
  assert.ok(near(r.slenderness, L0 / D), "slenderness L0/D = 2.67, under 5.26");
  assert.equal(r.buckling_risk, false);
});

test("Unground ends leave a gap: solid height is (Nt + 1) d, not Nt d", () => {
  const ground = computeSpringWireStress({ wire_diameter_in: 0.080, mean_coil_diameter_in: 0.75, force_lb: 5, total_coils: 10, free_length_in: 2.0, end_type: "squared-ground" });
  const plain = computeSpringWireStress({ wire_diameter_in: 0.080, mean_coil_diameter_in: 0.75, force_lb: 5, total_coils: 10, free_length_in: 2.0, end_type: "plain" });
  assert.ok(near(plain.solid_height_in - ground.solid_height_in, 0.080), "one extra wire diameter for unground");
});

test("A tight spring index runs the Wahl factor up fast", () => {
  const tight = computeSpringWireStress({ wire_diameter_in: 0.125, mean_coil_diameter_in: 0.5, force_lb: 5, total_coils: 10, free_length_in: 3.0, end_type: "squared-ground" });
  const loose = computeSpringWireStress({ wire_diameter_in: 0.0625, mean_coil_diameter_in: 0.75, force_lb: 5, total_coils: 10, free_length_in: 3.0, end_type: "squared-ground" });
  assert.ok(tight.wahl_factor > loose.wahl_factor, "C=4 Kw well above C=12 Kw");
  assert.ok(near(tight.wahl_factor, (4 * 4 - 1) / (4 * 4 - 4) + 0.615 / 4));
});

test("A slender spring trips the buckling flag", () => {
  const r = computeSpringWireStress({ wire_diameter_in: 0.080, mean_coil_diameter_in: 0.5, force_lb: 5, total_coils: 10, free_length_in: 4.0, end_type: "squared-ground" });
  assert.ok(near(r.slenderness, 4.0 / 0.5), "L0/D = 8 > 5.26");
  assert.equal(r.buckling_risk, true);
});

test("Guards: coil not above wire, non-positive force/coils/length, bad end type", () => {
  assert.ok(computeSpringWireStress({ wire_diameter_in: 0.75, mean_coil_diameter_in: 0.75, force_lb: 5, total_coils: 10, free_length_in: 2 }).error, "D = d refused");
  assert.ok(computeSpringWireStress({ wire_diameter_in: 0.080, mean_coil_diameter_in: 0.75, force_lb: 0, total_coils: 10, free_length_in: 2 }).error, "zero force refused");
  assert.ok(computeSpringWireStress({ wire_diameter_in: 0.080, mean_coil_diameter_in: 0.75, force_lb: 5, total_coils: 10, free_length_in: 2, end_type: "tapered" }).error, "bad end type refused");
});
