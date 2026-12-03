// ISO 1940 permissible residual unbalance from a balance grade: value-pin (calc-shop.js).
//
// computeRotorBalanceGrade is the ISO 1940-1 relation:
//   omega = 2 pi rpm / 60
//   permissible eccentricity e = G x 1000 / omega   (micrometres = g-mm per kg)
//   permissible unbalance U = e x mass ; per plane = U / planes
//   correction mass at radius = per-plane / radius_mm
// Permissible eccentricity is INVERSELY proportional to speed. Only the generic sweeps
// drove it. The formulas and the G6.3/3600rpm/50kg anchor (2.785 g) are authored here, not
// read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeRotorBalanceGrade } from "../../calc-shop.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("G6.3, 3600 rpm, 50 kg, 2 planes, 150 mm -> 2.785 g per plane", () => {
  const r = computeRotorBalanceGrade({ balance_grade: 6.3, rpm: 3600, rotor_mass_kg: 50, planes: 2, correction_radius_mm: 150 });
  assert.ok(near(r.omega_rad_s, 2 * Math.PI * 3600 / 60), "omega = 2 pi rpm / 60");
  assert.ok(near(r.omega_rad_s, 376.99111843077515));
  assert.ok(near(r.e_permissible, 6.3 * 1000 / r.omega_rad_s), "e = G x 1000 / omega");
  assert.ok(near(r.e_permissible, 16.711269024649013));
  assert.ok(near(r.u_permissible, r.e_permissible * 50), "U = e x mass");
  assert.ok(near(r.u_permissible, 835.5634512324507));
  assert.ok(near(r.per_plane, r.u_permissible / 2), "per plane = U / planes");
  assert.ok(near(r.correction_mass_g, r.per_plane / 150), "mass = per-plane / radius");
  assert.ok(near(r.correction_mass_g, 2.785211504108169));
});

test("Permissible unbalance is inversely proportional to speed", () => {
  const low = computeRotorBalanceGrade({ balance_grade: 6.3, rpm: 1800, rotor_mass_kg: 50, planes: 2, correction_radius_mm: 150 });
  const high = computeRotorBalanceGrade({ balance_grade: 6.3, rpm: 3600, rotor_mass_kg: 50, planes: 2, correction_radius_mm: 150 });
  assert.ok(near(high.e_permissible, low.e_permissible / 2), "2x rpm -> half the allowable eccentricity");
  assert.ok(near(high.u_permissible, low.u_permissible / 2), "and half the allowable unbalance");
});

test("A finer grade allows proportionally less unbalance", () => {
  const g63 = computeRotorBalanceGrade({ balance_grade: 6.3, rpm: 3600, rotor_mass_kg: 50, planes: 2, correction_radius_mm: 150 });
  const g25 = computeRotorBalanceGrade({ balance_grade: 2.5, rpm: 3600, rotor_mass_kg: 50, planes: 2, correction_radius_mm: 150 });
  assert.ok(near(g25.e_permissible, g63.e_permissible * 2.5 / 6.3), "e is linear in the grade number");
});

test("Guards: non-positive grade/rpm/mass/radius and fewer than 1 plane are refused", () => {
  assert.ok(computeRotorBalanceGrade({ balance_grade: 0, rpm: 3600, rotor_mass_kg: 50, correction_radius_mm: 150 }).error, "zero grade refused");
  assert.ok(computeRotorBalanceGrade({ balance_grade: 6.3, rpm: 0, rotor_mass_kg: 50, correction_radius_mm: 150 }).error, "zero rpm refused");
  assert.ok(computeRotorBalanceGrade({ balance_grade: 6.3, rpm: 3600, rotor_mass_kg: 0, correction_radius_mm: 150 }).error, "zero mass refused");
  assert.ok(computeRotorBalanceGrade({ balance_grade: 6.3, rpm: 3600, rotor_mass_kg: 50, planes: 0, correction_radius_mm: 150 }).error, "zero planes refused");
  assert.ok(computeRotorBalanceGrade({ balance_grade: 6.3, rpm: 3600, rotor_mass_kg: 50, correction_radius_mm: 0 }).error, "zero radius refused");
});
