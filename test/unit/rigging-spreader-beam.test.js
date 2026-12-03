// Spreader-bar sling tension and bar compression (vector resolution): value-pin (calc-rigging.js).
//
// computeSpreaderBeam: the top-sling angle = atan(top_height / (bar/2)); each top sling carries
//   (W/2)/sin(angle); the bar is in axial compression (W/2)/tan(angle); the beam midspan moment is
//   (W/2)(bar/2). Only the generic sweeps drove it. The resolution is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSpreaderBeam } from "../../calc-rigging.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("10,000 lb, 10 ft bar, 5 ft top height -> 45 deg, 7071 lb sling, 5000 lb compression", () => {
  const r = computeSpreaderBeam({ load_lb: 10000, bar_length_ft: 10, top_height_ft: 5 });
  assert.ok(near(r.sling_angle_deg, Math.atan(5 / (10 / 2)) * 180 / Math.PI), "angle = atan(top / (bar/2))");
  assert.equal(r.sling_angle_deg, 45);
  assert.ok(near(r.top_sling_tension_lb, (10000 / 2) / Math.sin(45 * Math.PI / 180)), "sling = (W/2)/sin(angle)");
  assert.ok(near(r.top_sling_tension_lb, 7071.067811865476));
  assert.ok(near(r.bar_compression_lb, (10000 / 2) / Math.tan(45 * Math.PI / 180)), "compression = (W/2)/tan(angle)");
  assert.ok(near(r.bar_compression_lb, 5000, 1e-9));
  assert.ok(near(r.beam_moment_ftlb, (10000 / 2) * (10 / 2)), "moment = (W/2)(bar/2)");
  assert.equal(r.beam_moment_ftlb, 25000);
  assert.equal(r.below_30_deg, false);
});

test("A low top height flattens the sling below 30 deg and raises its tension", () => {
  const tall = computeSpreaderBeam({ load_lb: 10000, bar_length_ft: 10, top_height_ft: 5 });
  const low = computeSpreaderBeam({ load_lb: 10000, bar_length_ft: 10, top_height_ft: 2 });
  assert.ok(low.sling_angle_deg < 30, "a 2 ft top height is a shallow angle");
  assert.equal(low.below_30_deg, true);
  assert.ok(low.top_sling_tension_lb > tall.top_sling_tension_lb, "a flatter sling carries more");
  assert.ok(low.bar_compression_lb > tall.bar_compression_lb, "and loads the bar more");
});

test("Guards: non-positive load, bar length, top height", () => {
  assert.ok(computeSpreaderBeam({ load_lb: 0, bar_length_ft: 10, top_height_ft: 5 }).error, "zero load refused");
  assert.ok(computeSpreaderBeam({ load_lb: 10000, bar_length_ft: 0, top_height_ft: 5 }).error, "zero bar refused");
  assert.ok(computeSpreaderBeam({ load_lb: 10000, bar_length_ft: 10, top_height_ft: 0 }).error, "zero top height refused");
});
