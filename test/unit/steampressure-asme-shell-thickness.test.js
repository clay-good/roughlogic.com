// ASME BPVC Section VIII UG-27 shell thickness: value-pin (calc-steampressure.js).
//
// computeAsmeShellThickness sizes a pressure-vessel wall by the UG-27
// circumferential-stress (hoop) equations: a cylinder needs t = PR/(SE - 0.6P),
// a sphere t = PR/(2SE - 0.2P), where S is the allowable stress, E the weld-joint
// efficiency, R the inside radius in the corroded condition; the corrosion
// allowance is added afterward. The thin-shell range is P <= 0.385 SE and
// t <= R/2 for a cylinder (0.665 SE, 0.356 R for a sphere). Only the generic
// bounds sweeps drove it; no test pinned the equations. Under-stating the wall
// of a pressure vessel is a rupture hazard, so each is pinned here, authored from
// ASME UG-27, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeAsmeShellThickness } from "../../calc-steampressure.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const IN = { design_pressure_psi: 100, inside_radius_in: 48, allowable_stress_psi: 17500, joint_efficiency: 1.0, corrosion_allowance_in: 0.125 };

test("UG-27(c)(1): a cylinder needs t = P*R / (S*E - 0.6*P)", () => {
  const r = computeAsmeShellThickness({ ...IN, geometry: "cylindrical" });
  assert.ok(near(r.se, 17500 * 1.0), "S*E");
  assert.ok(near(r.t_required_in, (100 * 48) / (17500 - 0.6 * 100)), "t_required");
  // The corrosion allowance is ADDED after the strength calculation.
  assert.ok(near(r.t_with_allowance_in, r.t_required_in + 0.125), "t + CA");
});

test("UG-27(d): a sphere needs t = P*R / (2*S*E - 0.2*P)", () => {
  const r = computeAsmeShellThickness({ ...IN, geometry: "spherical" });
  assert.ok(near(r.t_required_in, (100 * 48) / (2 * 17500 - 0.2 * 100)), "spherical t");
  // A sphere carries pressure in two directions, so it is thinner than the
  // cylinder at the same conditions.
  const cyl = computeAsmeShellThickness({ ...IN, geometry: "cylindrical" });
  assert.ok(r.t_required_in < cyl.t_required_in, "sphere thinner than cylinder");
});

test("Joint efficiency E enters S*E: no radiography (0.70) needs more wall than full (1.0)", () => {
  const full = computeAsmeShellThickness({ ...IN, joint_efficiency: 1.0 });
  const none = computeAsmeShellThickness({ ...IN, joint_efficiency: 0.70 });
  // E multiplies S in the denominator, so t = P*R / (0.70*S - 0.6*P) exactly.
  assert.ok(near(none.t_required_in, (100 * 48) / (0.70 * 17500 - 0.6 * 100)), "E=0.70 thickness");
  assert.ok(none.t_required_in > full.t_required_in, "less radiography -> thicker wall");
});

test("UG-27 thin-shell limits: 0.385 S E and R/2 (cylinder), 0.665 S E and 0.356 R (sphere)", () => {
  const cyl = computeAsmeShellThickness({ ...IN, geometry: "cylindrical" });
  assert.ok(near(cyl.pressure_limit_psi, 0.385 * 17500), "cylinder pressure limit 0.385 S E");
  assert.ok(near(cyl.thickness_limit_in, 0.5 * 48), "cylinder thickness limit R/2");
  const sph = computeAsmeShellThickness({ ...IN, geometry: "spherical" });
  assert.ok(near(sph.pressure_limit_psi, 0.665 * 17500), "sphere pressure limit 0.665 S E");
  assert.ok(near(sph.thickness_limit_in, 0.356 * 48), "sphere thickness limit 0.356 R");
  // At P = 100 psi, far below 0.385 S E, the section is inside the thin-shell range.
  assert.equal(cyl.outside_ug27, false, "inside UG-27 range");
});

test("A pressure above the thin-shell limit is flagged outside UG-27", () => {
  // P = 0.5 * S E = 8750 psi exceeds the 0.385 S E cylinder limit.
  const r = computeAsmeShellThickness({ ...IN, design_pressure_psi: 8750 });
  assert.equal(r.over_pressure_limit, true, "over the 0.385 S E pressure limit");
  assert.equal(r.outside_ug27, true);
});

test("MAWP inverts the thin-shell relation back to the design pressure", () => {
  const r = computeAsmeShellThickness({ ...IN, geometry: "cylindrical" });
  // MAWP = S E t / (R + 0.6 t); with t = t_required this recovers P.
  assert.ok(near(r.mawp_psi, (r.se * r.t_required_in) / (48 + 0.6 * r.t_required_in)), "cylinder MAWP form");
  assert.ok(near(r.mawp_psi, 100, 1e-6), "recovers the 100 psi design pressure");
});

test("Out-of-range inputs and an over-pressured denominator are refused", () => {
  assert.ok(computeAsmeShellThickness({ ...IN, geometry: "toroidal" }).error, "bad geometry");
  assert.ok(computeAsmeShellThickness({ ...IN, design_pressure_psi: 0 }).error, "P <= 0");
  assert.ok(computeAsmeShellThickness({ ...IN, inside_radius_in: 0 }).error, "R <= 0");
  assert.ok(computeAsmeShellThickness({ ...IN, allowable_stress_psi: 0 }).error, "S <= 0");
  assert.ok(computeAsmeShellThickness({ ...IN, joint_efficiency: 1.5 }).error, "E > 1");
  assert.ok(computeAsmeShellThickness({ ...IN, corrosion_allowance_in: -1 }).error, "CA < 0");
  // A pressure so high that S*E - 0.6*P <= 0 leaves the thin-shell formula undefined.
  assert.ok(computeAsmeShellThickness({ ...IN, design_pressure_psi: 40000 }).error, "denominator <= 0");
});
