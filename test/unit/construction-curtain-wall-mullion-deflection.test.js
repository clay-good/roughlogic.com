// Curtain wall mullion deflection (AAMA limit): value-pin (calc-construction.js).
//
// computeCurtainWallMullionDeflection sizes a simple-span mullion for its
// deflection limit: line load = wind pressure * tributary width (per ft, /12 for
// per in), the required moment of inertia I = 5*w*L^4/(384*E*delta), the moment
// w*L^2/8, and the required section modulus moment/allowable_stress. The AAMA
// deflection limit is L/175 up to a 13 ft 6 in (162 in) span and L/240 + 1/4 in
// beyond. Only the generic bounds sweeps drove it; no test pinned the values.
// These relations are simple-beam mechanics and the AAMA limit, not read from the
// calculator.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCurtainWallMullionDeflection } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Line load = wind * tributary width, per inch = /12", () => {
  const r = computeCurtainWallMullionDeflection({ span_in: 120, tributary_width_ft: 5, wind_pressure_psf: 30, modulus_psi: 10e6, allowable_stress_psi: 12000 });
  assert.ok(near(r.line_load_plf, 30 * 5), "150 lb/ft");
  assert.ok(near(r.line_load_pli, 30 * 5 / 12), "12.5 lb/in");
});

test("Example: L/175 limit, I = 5wL^4/(384 E delta) = 4.92 in^4", () => {
  const r = computeCurtainWallMullionDeflection({ span_in: 120, tributary_width_ft: 5, wind_pressure_psf: 30, modulus_psi: 10e6, allowable_stress_psi: 12000 });
  assert.ok(near(r.allowable_deflection_in, 120 / 175), "L/175 = 0.686 in");
  assert.match(r.limit_rule, /L\/175/, "short-span rule");
  const w = 30 * 5 / 12;
  assert.ok(near(r.required_i_in4, 5 * w * 120 ** 4 / (384 * 10e6 * (120 / 175))), "I = 4.92 in^4");
  assert.ok(Math.abs(r.required_i_in4 - 4.92) < 0.01, "about 4.92 in^4 as the note states");
});

test("Moment = w*L^2/8 and required S = moment/allowable stress", () => {
  const r = computeCurtainWallMullionDeflection({ span_in: 120, tributary_width_ft: 5, wind_pressure_psf: 30, modulus_psi: 10e6, allowable_stress_psi: 12000 });
  const w = 30 * 5 / 12;
  assert.ok(near(r.moment_in_lb, w * 120 ** 2 / 8), "M = 22500 in-lb");
  assert.ok(near(r.required_s_in3, (w * 120 ** 2 / 8) / 12000), "S = 1.875 in^3");
  // No allowable stress -> no required S.
  const noStress = computeCurtainWallMullionDeflection({ span_in: 120, tributary_width_ft: 5, wind_pressure_psf: 30, modulus_psi: 10e6, allowable_stress_psi: 0 });
  assert.equal(noStress.required_s_in3, null, "S is null when stress is 0");
});

test("The deflection limit switches to L/240 + 1/4 in past a 162 in span", () => {
  const short = computeCurtainWallMullionDeflection({ span_in: 162, tributary_width_ft: 5, wind_pressure_psf: 30, modulus_psi: 10e6, allowable_stress_psi: 0 });
  assert.ok(near(short.allowable_deflection_in, 162 / 175), "162 in is still L/175");
  assert.match(short.limit_rule, /L\/175/);
  const long = computeCurtainWallMullionDeflection({ span_in: 180, tributary_width_ft: 5, wind_pressure_psf: 30, modulus_psi: 10e6, allowable_stress_psi: 0 });
  assert.ok(near(long.allowable_deflection_in, 180 / 240 + 0.25), "past 162 in: L/240 + 1/4 in");
  assert.match(long.limit_rule, /L\/240/);
});

test("Required stiffness scales as the cube of the span (L^4 / L)", () => {
  const a = computeCurtainWallMullionDeflection({ span_in: 100, tributary_width_ft: 5, wind_pressure_psf: 30, modulus_psi: 10e6, allowable_stress_psi: 0 });
  const b = computeCurtainWallMullionDeflection({ span_in: 150, tributary_width_ft: 5, wind_pressure_psf: 30, modulus_psi: 10e6, allowable_stress_psi: 0 });
  // Both on L/175: I ~ L^4/(L/175) = L^3, so the ratio is (150/100)^3 = 3.375.
  assert.ok(near(b.required_i_in4 / a.required_i_in4, (150 / 100) ** 3), "I ratio = 1.5^3 = 3.375");
});

test("Non-positive span, tributary width, wind, and modulus are refused", () => {
  assert.ok(computeCurtainWallMullionDeflection({ span_in: 0, tributary_width_ft: 5, wind_pressure_psf: 30 }).error, "zero span refused");
  assert.ok(computeCurtainWallMullionDeflection({ span_in: 120, tributary_width_ft: 0, wind_pressure_psf: 30 }).error, "zero tributary refused");
  assert.ok(computeCurtainWallMullionDeflection({ span_in: 120, tributary_width_ft: 5, wind_pressure_psf: 0 }).error, "zero wind refused");
  assert.ok(computeCurtainWallMullionDeflection({ span_in: 120, tributary_width_ft: 5, wind_pressure_psf: 30, modulus_psi: 0 }).error, "zero modulus refused");
});
