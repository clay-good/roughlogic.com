// Hydraulic line fluid velocity and sizing: value-pin (calc-mechanic.js).
//
// computeHydraulicLineVelocity is the derived velocity relation:
//   V(ft/s) = (231/720) x Q(gpm) / A(in^2) ; 231/720 = 0.3208333 (231 in^3/gal / 60 s / 12 in/ft)
//   A = (pi/4) ID^2 ; bands: suction 2-4, return 4-13, pressure 7-18 ft/s (conservative set)
// Only the generic sweeps drove it. The 0.3208 constant and the default velocity bands are
// authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeHydraulicLineVelocity } from "../../calc-mechanic.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const K = 231 / (60 * 12); // 0.3208333...

test("20 gpm through a 0.625 in pressure line -> 20.9 ft/s, OVER the 18 ft/s ceiling", () => {
  const r = computeHydraulicLineVelocity({ flow_gpm: 20, inside_dia_in: 0.625, line_type: "pressure" });
  const area = Math.PI / 4 * 0.625 * 0.625;
  assert.ok(near(r.area_in2, area), "A = (pi/4) ID^2");
  assert.ok(near(r.velocity_fps, K * 20 / area), "V = 0.3208 Q / A");
  assert.ok(near(r.velocity_fps, 20.91508158818294));
  assert.equal(r.band_max_fps, 18, "pressure band ceiling");
  assert.equal(r.over, true, "20.9 > 18");
  assert.ok(near(r.min_dia_in, Math.sqrt(4 * (K * 20 / 18) / Math.PI)), "min ID to hit the ceiling");
  assert.ok(near(r.max_flow_gpm, 18 * area / K), "max flow this line passes at the ceiling");
});

test("The band ceiling varies by line type; an override replaces it", () => {
  const suction = computeHydraulicLineVelocity({ flow_gpm: 5, inside_dia_in: 0.75, line_type: "suction" });
  assert.equal(suction.band_max_fps, 4, "suction ceiling is far lower (cavitation)");
  const over = computeHydraulicLineVelocity({ flow_gpm: 5, inside_dia_in: 0.75, line_type: "pressure", max_velocity_override_fps: 25 });
  assert.equal(over.band_max_fps, 25, "override wins over the default band");
});

test("Velocity falls with the square of the diameter at fixed flow", () => {
  const small = computeHydraulicLineVelocity({ flow_gpm: 10, inside_dia_in: 0.5, line_type: "pressure" });
  const big = computeHydraulicLineVelocity({ flow_gpm: 10, inside_dia_in: 1.0, line_type: "pressure" });
  assert.ok(near(big.velocity_fps, small.velocity_fps / 4), "double the ID -> quarter the velocity");
});

test("Guards: bad line type, non-positive flow/ID, and a negative override are refused", () => {
  assert.ok(computeHydraulicLineVelocity({ flow_gpm: 20, inside_dia_in: 0.625, line_type: "drain" }).error, "unknown line type refused");
  assert.ok(computeHydraulicLineVelocity({ flow_gpm: 0, inside_dia_in: 0.625, line_type: "pressure" }).error, "zero flow refused");
  assert.ok(computeHydraulicLineVelocity({ flow_gpm: 20, inside_dia_in: 0.625, line_type: "pressure", max_velocity_override_fps: -1 }).error, "negative override refused");
});
