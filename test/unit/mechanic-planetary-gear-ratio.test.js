// Single-stage planetary (epicyclic) gear ratio (Willis): value-pin (calc-mechanic.js).
//
// computePlanetaryGearRatio uses the Willis superposition method:
//   R0 = Nr/Ns ; planet teeth Np = (Nr - Ns)/2 (concentric constraint)
//   ring fixed / sun->carrier: ratio = 1 + R0 ; carrier fixed / sun->ring: ratio = -R0
//   output speed = input / ratio ; negative ratio reverses the output
// Only the generic sweeps drove it. The 1+R0 reduction, the -R0 reversal, and Np = (Nr-Ns)/2
// are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computePlanetaryGearRatio } from "../../calc-mechanic.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("30 sun, 72 ring, 3400 rpm, ring fixed sun->carrier -> 3.4:1, 1000 rpm out, 21 planets", () => {
  const r = computePlanetaryGearRatio({ sun_teeth: 30, ring_teeth: 72, input_speed_rpm: 3400, configuration: "ring-fixed-sun-carrier" });
  assert.ok(near(r.basic_ratio_R0, 72 / 30), "R0 = Nr/Ns = 2.4");
  assert.ok(near(r.gear_ratio, 1 + 72 / 30), "ring-fixed reduction = 1 + R0 = 3.4");
  assert.equal(r.gear_ratio, 3.4);
  assert.ok(near(r.output_speed_rpm, 3400 / 3.4), "out = in / ratio");
  assert.equal(r.output_speed_rpm, 1000);
  assert.equal(r.planet_teeth, 21, "Np = (Nr - Ns)/2 = 21");
  assert.equal(r.reversed, false);
});

test("Holding the carrier reverses the output: the SAME gears give ratio -R0", () => {
  const r = computePlanetaryGearRatio({ sun_teeth: 30, ring_teeth: 72, input_speed_rpm: 3400, configuration: "carrier-fixed-sun-ring" });
  assert.ok(near(r.gear_ratio, -(72 / 30)), "carrier-fixed sun->ring = -R0 = -2.4");
  assert.equal(r.reversed, true);
  assert.ok(r.output_speed_rpm < 0, "output turns opposite the input");
});

test("Driving the carrier overdrives: ring-fixed carrier->sun gives 1/(1+R0) < 1", () => {
  const r = computePlanetaryGearRatio({ sun_teeth: 30, ring_teeth: 72, input_speed_rpm: 3400, configuration: "ring-fixed-carrier-sun" });
  assert.ok(near(r.gear_ratio, 1 / (1 + 72 / 30)), "overdrive ratio below 1");
  assert.ok(r.gear_ratio < 1);
});

test("An odd ring-minus-sun flags a non-integer planet tooth count", () => {
  const r = computePlanetaryGearRatio({ sun_teeth: 30, ring_teeth: 71, input_speed_rpm: 3400, configuration: "ring-fixed-sun-carrier" });
  assert.ok(r.planet_flag && /not an integer/.test(r.planet_flag), "Nr - Ns odd -> non-integer planet, flagged");
});

test("Guards: non-positive teeth, ring not greater than sun, non-positive input, unknown config", () => {
  assert.ok(computePlanetaryGearRatio({ sun_teeth: 0, ring_teeth: 72, input_speed_rpm: 3400 }).error, "zero sun refused");
  assert.ok(computePlanetaryGearRatio({ sun_teeth: 72, ring_teeth: 30, input_speed_rpm: 3400 }).error, "ring <= sun refused");
  assert.ok(computePlanetaryGearRatio({ sun_teeth: 30, ring_teeth: 72, input_speed_rpm: 0 }).error, "zero input refused");
  assert.ok(computePlanetaryGearRatio({ sun_teeth: 30, ring_teeth: 72, input_speed_rpm: 3400, configuration: "both-fixed" }).error, "unknown config refused");
});
