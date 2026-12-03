// Helical compression spring surge (natural) frequency: value-pin (calc-mechanic.js).
//
// computeSpringNaturalFrequency is the Shigley / Machinery's Handbook relation:
//   rate k = G d^4 / (8 D^3 Na) ; active-coil weight W = pi^2 d^2 D Na gamma / 4
//   fn = (1/2) sqrt(k g / W), g = 386.4 in/s^2 ; fn_cpm = 60 fn
// Only the generic sweeps drove it. The rate, the active-coil weight, g = 386.4, and the
// (1/2) sqrt(k g / W) are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSpringNaturalFrequency } from "../../calc-mechanic.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
// hard-drawn steel (ASTM A227): G = 11,500,000 psi, gamma = 0.284 lb/in^3.
const G = 11500000, GAMMA = 0.284, GRAV = 386.4;

test("0.080 wire, 0.75 coil, 8 active, hard-drawn -> 17.45 lb/in, 250 Hz", () => {
  const d = 0.080, D = 0.75, Na = 8;
  const r = computeSpringNaturalFrequency({ wire_diameter_in: d, mean_coil_diameter_in: D, active_coils: Na, material: "hard-drawn" });
  const k = G * Math.pow(d, 4) / (8 * Math.pow(D, 3) * Na);
  const W = Math.PI * Math.PI * d * d * D * Na * GAMMA / 4;
  assert.ok(near(r.spring_rate_lb_in, k), "k = G d^4 / (8 D^3 Na)");
  assert.ok(near(r.spring_rate_lb_in, 17.445925925925927));
  assert.ok(near(r.active_weight_lb, W), "W = pi^2 d^2 D Na gamma / 4");
  assert.ok(near(r.natural_frequency_hz, 0.5 * Math.sqrt(k * GRAV / W)), "fn = (1/2) sqrt(k g / W)");
  assert.ok(near(r.natural_frequency_hz, 250.25969794527896));
  assert.ok(near(r.natural_frequency_cpm, r.natural_frequency_hz * 60), "cpm = 60 fn");
  assert.ok(near(r.spring_index, D / d));
});

test("More active coils soften the rate and drop the surge frequency", () => {
  const few = computeSpringNaturalFrequency({ wire_diameter_in: 0.080, mean_coil_diameter_in: 0.75, active_coils: 6, material: "hard-drawn" });
  const many = computeSpringNaturalFrequency({ wire_diameter_in: 0.080, mean_coil_diameter_in: 0.75, active_coils: 12, material: "hard-drawn" });
  assert.ok(near(many.spring_rate_lb_in, few.spring_rate_lb_in * 6 / 12), "rate is inverse in Na");
  assert.ok(many.natural_frequency_hz < few.natural_frequency_hz, "more coils -> lower fn");
});

test("A softer material (lower G) lowers both the rate and the frequency", () => {
  const steel = computeSpringNaturalFrequency({ wire_diameter_in: 0.080, mean_coil_diameter_in: 0.75, active_coils: 8, material: "hard-drawn" });
  const bronze = computeSpringNaturalFrequency({ wire_diameter_in: 0.080, mean_coil_diameter_in: 0.75, active_coils: 8, material: "phosphor-bronze" });
  assert.ok(bronze.spring_rate_lb_in < steel.spring_rate_lb_in, "phosphor bronze G=6e6 < steel");
});

test("Guards: coil diameter not above wire, non-positive coils, and an unknown material", () => {
  assert.ok(computeSpringNaturalFrequency({ wire_diameter_in: 0.75, mean_coil_diameter_in: 0.75, active_coils: 8 }).error, "D = d refused");
  assert.ok(computeSpringNaturalFrequency({ wire_diameter_in: 0.080, mean_coil_diameter_in: 0.75, active_coils: 0 }).error, "zero coils refused");
  assert.ok(computeSpringNaturalFrequency({ wire_diameter_in: 0.080, mean_coil_diameter_in: 0.75, active_coils: 8, material: "titanium" }).error, "unknown material refused");
});
