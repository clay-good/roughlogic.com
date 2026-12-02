// Continuous welded rail thermal force: value-pin (calc-rail.js).
//
// computeCwrThermalForce is the restrained-rail thermal force
// F = A*E*alpha*(T_rail - T_neutral), with the rail running hotter than the air
// by a sun adder. The force per degree depends only on area, modulus, and
// expansion coefficient, not on the length of rail. Only the generic bounds
// sweeps drove it; no test pinned the values. They are the restrained-bar
// relation (49 CFR 213 CWR), not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCwrThermalForce } from "../../calc-rail.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const base = { rail_area_in2: 13.0, modulus_psi: 30000000, alpha_per_degf: 0.0000065, neutral_temp_f: 95, air_temp_f: 95, sun_adder_f: 25 };

test("Force per degree = A*E*alpha (independent of rail length)", () => {
  const r = computeCwrThermalForce(base);
  assert.ok(near(r.force_per_degf_lb, 13.0 * 30000000 * 0.0000065), "A E alpha");
  // 13 * 30e6 * 6.5e-6 = 2535 lb/degF.
  assert.ok(Math.abs(r.force_per_degf_lb - 2535) < 1e-6, `2535 lb/degF, got ${r.force_per_degf_lb}`);
});

test("Rail temperature is air + sun adder; the differential is from neutral", () => {
  const r = computeCwrThermalForce(base);
  assert.ok(near(r.rail_temp_f, 95 + 25), "rail = air + sun");
  assert.ok(near(r.differential_f, (95 + 25) - 95), "differential = rail - neutral");
});

test("Thermal force F = |A*E*alpha*(T_rail - T_neutral)|; the track carries two rails", () => {
  const r = computeCwrThermalForce(base);
  assert.ok(near(r.force_per_rail_lb, Math.abs(2535 * 25)), "|force/degF * differential|");
  assert.equal(r.force_per_rail_lb, 63375, "example -> 63,375 lb/rail");
  assert.ok(near(r.force_track_lb, 2 * r.force_per_rail_lb), "track = 2 rails");
});

test("Above neutral is compression (buckling); below is tension (pull-apart); at neutral is none", () => {
  assert.match(computeCwrThermalForce(base).state, /compression/, "120 F rail > 95 F neutral");
  const cold = computeCwrThermalForce({ ...base, air_temp_f: 20, sun_adder_f: 0 });
  assert.match(cold.state, /tension/, "20 F rail < 95 F neutral");
  // Force magnitude is still positive in tension (the sign is carried by the differential/state).
  assert.ok(cold.force_per_rail_lb > 0, "tension force is a magnitude");
  assert.ok(near(cold.differential_f, 20 - 95), "negative differential");
  const atNeutral = computeCwrThermalForce({ ...base, air_temp_f: 95, sun_adder_f: 0 });
  assert.equal(atNeutral.force_per_rail_lb, 0, "rail at neutral -> no force");
});

test("Invalid inputs and unit-slip guards are refused", () => {
  assert.ok(computeCwrThermalForce({ ...base, rail_area_in2: 0 }).error, "A <= 0");
  assert.ok(computeCwrThermalForce({ ...base, alpha_per_degf: 0 }).error, "alpha <= 0");
  assert.ok(computeCwrThermalForce({ ...base, sun_adder_f: -5 }).error, "negative sun adder");
  assert.ok(computeCwrThermalForce({ ...base, neutral_temp_f: null }).error, "blank neutral temp");
  assert.ok(computeCwrThermalForce({ ...base, alpha_per_degf: 6.5 }).error, "alpha entered as 6.5 not 0.0000065");
  assert.ok(computeCwrThermalForce({ ...base, modulus_psi: 30000 }).error, "modulus entered as ksi");
});
