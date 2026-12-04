// Rotating-machinery forcing frequencies: value-pin (calc-millwright.js).
//
// computeVibrationForcingFrequencies: 1x = rpm/60, blade pass = 1x * blade count, gear mesh = 1x *
//   tooth count, twice line frequency for electrical faults. Only the generic sweeps drove it. Values
//   authored from the standard forcing-frequency relations, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeVibrationForcingFrequencies as compute } from "../../calc-millwright.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("1780 rpm, 7-vane impeller, 31-tooth gear, 60 Hz line", () => {
  const r = compute({ rpm: 1780, blade_count: 7, gear_tooth_count: 31, line_frequency_hz: 60 });
  const onex = 1780 / 60;
  assert.ok(near(r.one_x_hz, onex), "1x = 29.667 Hz");
  assert.ok(near(r.two_x_hz, 2 * onex), "2x harmonic");
  assert.ok(near(r.blade_pass_hz, onex * 7), "blade pass 207.67 Hz");
  assert.ok(near(r.gear_mesh_hz, onex * 31), "gear mesh 919.67 Hz");
  assert.ok(near(r.gear_sideband_high_hz, onex * 31 + onex), "sidebands spaced at 1x");
  assert.ok(near(r.twice_line_hz, 120), "twice line = 120 Hz, electrical");
});

test("Belt frequency = 1x * pi * sheave / belt length", () => {
  const r = compute({ rpm: 1780, belt_length_in: 60, sheave_diameter_in: 10 });
  assert.ok(near(r.belt_frequency_hz, (1780 / 60) * Math.PI * 10 / 60));
});

test("Guards: non-positive rpm, fractional tooth count", () => {
  assert.ok(compute({ rpm: 0, blade_count: 7 }).error, "zero rpm");
  assert.ok(compute({ rpm: 1780, gear_tooth_count: 31.5 }).error, "teeth must be whole");
});
