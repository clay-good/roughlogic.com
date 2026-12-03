// Minimum spreader-bar top height so the sling stays within WLL (with the ASME B30.9 30-deg floor): value-pin.
//
// computeSpreaderBeamMinHeight: the angle that just holds the top-sling tension at the WLL is
//   asin(load/(2 x WLL)); if that is below 30 deg the ASME B30.9 floor governs (30 deg). Then
//   min top height = (bar/2) x tan(angle) and bar compression = (W/2)/tan(angle). Only the generic sweeps
//   drove it. The inverse and the 30-deg floor are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSpreaderBeamMinHeight } from "../../calc-rigging.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("10,000 lb, 10 ft bar, 8000 lb sling WLL -> 38.68 deg, 4.003 ft min height", () => {
  const r = computeSpreaderBeamMinHeight({ load_lb: 10000, bar_length_ft: 10, sling_wll_lb: 8000 });
  const angle = Math.asin(10000 / (2 * 8000));
  assert.ok(near(r.sling_angle_deg, angle * 180 / Math.PI), "angle = asin(load/(2 WLL))");
  assert.ok(near(r.sling_angle_deg, 38.68218745348944));
  assert.equal(r.angle_floor_governs, false, "38.68 deg is above the 30 deg floor");
  assert.ok(near(r.min_top_height_ft, (10 / 2) * Math.tan(angle)), "min top = (bar/2) tan(angle)");
  assert.ok(near(r.min_top_height_ft, 4.003203845127178));
  assert.ok(near(r.bar_compression_lb, (10000 / 2) / Math.tan(angle)), "compression = (W/2)/tan(angle)");
});

test("A very strong sling would allow a flatter angle, so the 30-deg B30.9 floor governs", () => {
  const r = computeSpreaderBeamMinHeight({ load_lb: 10000, bar_length_ft: 10, sling_wll_lb: 20000 });
  assert.equal(r.angle_floor_governs, true, "asin(0.25)=14.5 deg is below 30, so held at 30");
  assert.ok(near(r.sling_angle_deg, 30, 1e-9));
  assert.ok(near(r.min_top_height_ft, (10 / 2) * Math.tan(30 * Math.PI / 180)), "height at the 30 deg floor");
  assert.ok(near(r.min_top_height_ft, 2.8867513459481287));
});

test("Each top sling carries at least W/2 even vertical, so WLL must exceed half the load", () => {
  assert.ok(computeSpreaderBeamMinHeight({ load_lb: 10000, bar_length_ft: 10, sling_wll_lb: 5000 }).error, "WLL = W/2 refused");
  assert.ok(computeSpreaderBeamMinHeight({ load_lb: 10000, bar_length_ft: 10, sling_wll_lb: 4000 }).error, "WLL below W/2 refused");
});

test("Guards: non-positive load, bar length, WLL", () => {
  assert.ok(computeSpreaderBeamMinHeight({ load_lb: 0, bar_length_ft: 10, sling_wll_lb: 8000 }).error, "zero load refused");
  assert.ok(computeSpreaderBeamMinHeight({ load_lb: 10000, bar_length_ft: 0, sling_wll_lb: 8000 }).error, "zero bar refused");
  assert.ok(computeSpreaderBeamMinHeight({ load_lb: 10000, bar_length_ft: 10, sling_wll_lb: 0 }).error, "zero WLL refused");
});
