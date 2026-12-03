// Theatrical beam diameter and center illuminance: value-pin (calc-stage.js).
//
// computeLightingBeam: beam diameter = 2 x throw x tan(beam angle/2); center illuminance by the inverse-
//   square law E = candela / distance^2 (lux at metres, foot-candles at feet). When intensity is given as
//   total lumens, candela = lumens / solid angle, solid angle = 2 pi (1 - cos(half angle)). Only the generic
//   sweeps drove it. The photometry is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeLightingBeam as compute } from "../../calc-stage.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const half = (deg) => (deg / 2) * Math.PI / 180;

test("20 deg beam, 30 ft throw, 100000 cd -> 10.58 ft beam, 111.1 fc on axis", () => {
  const r = compute({ beam_angle_deg: 20, throw_distance: 30, distance_unit: "ft", source: "candela", candela: 100000 });
  assert.ok(near(r.beam_diameter_ft, 2 * 30 * Math.tan(half(20))), "2 throw tan(angle/2)");
  assert.ok(near(r.illuminance_fc, 100000 / (30 * 30)), "E = I / d^2 (feet)");
  assert.ok(near(r.illuminance_lux, 100000 / ((30 * 0.3048) * (30 * 0.3048))), "lux at the metric throw");
  assert.ok(near(r.beam_diameter_ft, 10.5796, 1e-4), "~10.6 ft spot");
  assert.ok(near(r.illuminance_fc, 111.1111, 1e-4), "~111 fc");
  assert.equal(r.candela_derived, false, "candela given directly");
});

test("From total lumens: candela = lumens / (2 pi (1 - cos(half angle)))", () => {
  const r = compute({ beam_angle_deg: 20, throw_distance: 30, distance_unit: "ft", source: "lumens", lumens: 100000 });
  const sr = 2 * Math.PI * (1 - Math.cos(half(20)));
  assert.ok(near(r.candela, 100000 / sr), "lumens spread over the cone's solid angle");
  assert.equal(r.candela_derived, true, "flagged as an average-over-cone estimate");
});

test("Illuminance falls with the square of the throw (double the distance -> quarter the fc)", () => {
  const near_t = compute({ beam_angle_deg: 20, throw_distance: 15, candela: 100000 });
  const far_t = compute({ beam_angle_deg: 20, throw_distance: 30, candela: 100000 });
  assert.ok(near(near_t.illuminance_fc, 4 * far_t.illuminance_fc), "inverse-square");
});

test("Guards: beam angle out of (0,180), non-positive throw, bad unit, missing intensity", () => {
  assert.ok(compute({ beam_angle_deg: 0, throw_distance: 30, candela: 100000 }).error, "zero angle refused");
  assert.ok(compute({ beam_angle_deg: 20, throw_distance: 0, candela: 100000 }).error, "zero throw refused");
  assert.ok(compute({ beam_angle_deg: 20, throw_distance: 30, distance_unit: "cubits", candela: 100000 }).error, "bad unit refused");
  assert.ok(compute({ beam_angle_deg: 20, throw_distance: 30, source: "candela", candela: 0 }).error, "zero candela refused");
});
