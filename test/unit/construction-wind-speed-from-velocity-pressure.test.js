// ASCE 7 wind speed from velocity pressure: value-pin (calc-construction.js).
//
// computeWindSpeedFromVelocityPressure inverts the ASCE 7 velocity-pressure
// relation q = 0.00256 * V^2 (V in mph, q in psf) to recover V = sqrt(q/0.00256).
// Only the generic sweeps drove it; no test pinned the output. The 0.00256
// coefficient is the ASCE 7 value, authored here from the standard, not read
// from the calculator.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeWindSpeedFromVelocityPressure } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

// ASCE 7 coefficient, authored from the standard (q = 0.00256 V^2).
const ASCE7_K = 0.00256;

test("Round-trip: V=115 mph gives q=33.856 psf, which recovers 115 mph", () => {
  const q = ASCE7_K * 115 * 115; // 0.00256 * 13225 = 33.856 psf
  assert.ok(near(q, 33.856), "the forward relation at 115 mph");
  const r = computeWindSpeedFromVelocityPressure({ velocity_pressure_psf: q });
  assert.ok(near(r.wind_speed_mph, 115), "inverts exactly back to 115 mph");
});

test("Example q=25 psf gives V = sqrt(25/0.00256) = 98.82 mph", () => {
  const r = computeWindSpeedFromVelocityPressure({ velocity_pressure_psf: 25 });
  assert.ok(near(r.wind_speed_mph, Math.sqrt(25 / ASCE7_K)), "matches the independent recompute");
  assert.ok(near(r.wind_speed_mph, 98.8211769), "98.82 mph");
});

test("The coefficient is 0.00256: a round number of q maps to the right V", () => {
  // At q = 2.56 psf the coefficient makes V = sqrt(2.56/0.00256) = sqrt(1000) = 31.62 mph.
  const r = computeWindSpeedFromVelocityPressure({ velocity_pressure_psf: 2.56 });
  assert.ok(near(r.wind_speed_mph, Math.sqrt(1000)), "2.56/0.00256 = 1000 exactly");
  assert.ok(near(r.wind_speed_mph, 31.6227766), "31.62 mph");
});

test("Monotonic: more velocity pressure means a higher wind speed", () => {
  const lo = computeWindSpeedFromVelocityPressure({ velocity_pressure_psf: 20 }).wind_speed_mph;
  const hi = computeWindSpeedFromVelocityPressure({ velocity_pressure_psf: 40 }).wind_speed_mph;
  assert.ok(hi > lo, "40 psf resolves to a faster wind than 20 psf");
  // Doubling q multiplies V by sqrt(2), since V scales with sqrt(q).
  assert.ok(near(hi / lo, Math.SQRT2), "doubling q raises V by sqrt(2)");
});

test("Zero or negative velocity pressure is refused", () => {
  assert.ok(computeWindSpeedFromVelocityPressure({ velocity_pressure_psf: 0 }).error, "zero refused");
  assert.ok(computeWindSpeedFromVelocityPressure({ velocity_pressure_psf: -5 }).error, "negative refused");
});
