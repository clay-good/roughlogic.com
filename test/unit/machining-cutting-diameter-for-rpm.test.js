// Cutting diameter at a target spindle RPM: value-pin (calc-machining.js).
//
// computeCuttingDiameterForRpm: inverse of RPM = 12 x SFM / (pi x D), so D = 12 x SFM / (pi x RPM); at a
//   fixed surface speed a larger diameter turns slower, so a machine's max RPM sets the smallest cutter
//   that still reaches the full SFM. Only the generic sweeps drove it. The 12/pi speed relation is
//   authored here from the speeds-and-feeds method (Machinery's Handbook), not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCuttingDiameterForRpm as compute } from "../../calc-machining.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("100 SFM at 1000 RPM -> 0.38197 in diameter; the 12/pi constant", () => {
  const r = compute({ surface_speed_sfm: 100, target_rpm: 1000 });
  assert.ok(near(r.diameter_in, (12 * 100) / (Math.PI * 1000)), "12 SFM / (pi RPM)");
  assert.ok(near(r.diameter_in, 0.381972, 1e-5), "~0.382 in");
  assert.ok(near(r.sfm_to_rpm_const, 12 / Math.PI), "12/pi = 3.8197");
});

test("Halving the RPM doubles the diameter at the same surface speed", () => {
  const a = compute({ surface_speed_sfm: 100, target_rpm: 1000 });
  const b = compute({ surface_speed_sfm: 100, target_rpm: 500 });
  assert.ok(near(b.diameter_in, 2 * a.diameter_in), "D is inverse in RPM");
});

test("Guards: non-positive surface speed or RPM", () => {
  assert.ok(compute({ surface_speed_sfm: 0, target_rpm: 1000 }).error, "zero SFM refused");
  assert.ok(compute({ surface_speed_sfm: 100, target_rpm: 0 }).error, "zero RPM refused");
});
