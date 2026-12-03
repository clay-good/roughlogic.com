// Throw distance to light a pool of a given diameter: value-pin (calc-stage.js).
//
// computeLightingThrowForPool: inverse of beam diameter = 2 x throw x tan(angle/2), so
//   throw = D / (2 x tan(beam angle/2)). A wider beam reaches the same pool from a shorter throw. Only the
//   generic sweeps drove it. The inverse is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeLightingThrowForPool as compute } from "../../calc-stage.js";
import { computeLightingBeam } from "../../calc-stage.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const half = (deg) => (deg / 2) * Math.PI / 180;

test("10.58 ft pool, 20 deg beam -> 30.0 ft throw", () => {
  const r = compute({ target_pool_diameter: 10.58, beam_angle_deg: 20, distance_unit: "ft" });
  assert.ok(near(r.throw_distance, 10.58 / (2 * Math.tan(half(20)))), "D / (2 tan(angle/2))");
  assert.ok(near(r.throw_distance, 30.0011, 1e-4), "~30 ft");
  assert.equal(r.distance_unit, "ft", "unit echoed");
});

test("Round-trips the lighting-beam tile: the throw reproduces the pool diameter", () => {
  const t = compute({ target_pool_diameter: 12, beam_angle_deg: 26, distance_unit: "ft" }).throw_distance;
  const back = computeLightingBeam({ beam_angle_deg: 26, throw_distance: t, distance_unit: "ft", candela: 1000 });
  assert.ok(near(back.beam_diameter_ft, 12), "forward tile recovers the 12 ft spot");
});

test("A wider beam reaches the same pool from a shorter throw", () => {
  const narrow = compute({ target_pool_diameter: 10, beam_angle_deg: 10 }).throw_distance;
  const wide = compute({ target_pool_diameter: 10, beam_angle_deg: 40 }).throw_distance;
  assert.ok(wide < narrow, "bigger angle -> shorter throw");
});

test("Guards: non-positive diameter, beam angle out of (0,180), bad unit", () => {
  assert.ok(compute({ target_pool_diameter: 0, beam_angle_deg: 20 }).error, "zero diameter refused");
  assert.ok(compute({ target_pool_diameter: 10, beam_angle_deg: 180 }).error, "180 deg refused");
  assert.ok(compute({ target_pool_diameter: 10, beam_angle_deg: 20, distance_unit: "yards" }).error, "bad unit refused");
});
