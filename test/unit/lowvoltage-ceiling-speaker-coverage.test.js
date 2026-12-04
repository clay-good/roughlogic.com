// Ceiling speaker coverage and spacing: value-pin (calc-lowvoltage.js).
//
// computeCeilingSpeakerCoverage: coverage diameter at the ear plane = 2 x (ceiling - ear) x
//   tan(coverage angle / 2); edge-to-edge spacing = diameter, minimum-overlap spacing = D/sqrt(2);
//   count = ceil(area / spacing^2). Only the generic sweeps drove it. Values authored from the
//   coverage geometry, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCeilingSpeakerCoverage as compute } from "../../calc-lowvoltage.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Diameter uses tan of the half-angle (60 deg, tan 30 != 1)", () => {
  // A non-90 angle so tan(angle/2) is not the special value 1 where sin=cos=tan would collide.
  const r = compute({ ceiling_ft: 10, ear_ft: 4, coverage_deg: 60, room_area_ft2: 1200, layout: "edge_to_edge" });
  assert.ok(near(r.diameter_ft, 2 * (10 - 4) * Math.tan(30 * Math.PI / 180)), "6.93 ft diameter");
});

test("10 ft ceiling, 4 ft ear, 90 deg, 1200 ft^2, edge-to-edge", () => {
  const r = compute({ ceiling_ft: 10, ear_ft: 4, coverage_deg: 90, room_area_ft2: 1200, layout: "edge_to_edge" });
  assert.ok(near(r.diameter_ft, 2 * (10 - 4) * Math.tan(45 * Math.PI / 180)), "12 ft diameter");
  assert.ok(near(r.spacing_ft, r.diameter_ft), "edge-to-edge spacing = diameter");
  assert.equal(r.count, 9, "ceil(1200 / 144)");
});

test("Minimum-overlap spacing is diameter / sqrt(2)", () => {
  const r = compute({ ceiling_ft: 10, ear_ft: 4, coverage_deg: 90, room_area_ft2: 1200, layout: "minimum_overlap" });
  assert.ok(near(r.spacing_ft, r.diameter_ft * Math.SQRT1_2), "0.707 x diameter");
  assert.equal(r.count, Math.ceil(1200 / (r.spacing_ft * r.spacing_ft) - 1e-9), "more speakers than edge-to-edge");
});

test("Guards: ear above ceiling, coverage out of range", () => {
  assert.ok(compute({ ceiling_ft: 4, ear_ft: 10, coverage_deg: 90, room_area_ft2: 1200 }).error, "ceiling above ear");
  assert.ok(compute({ ceiling_ft: 10, ear_ft: 4, coverage_deg: 200, room_area_ft2: 1200 }).error, "coverage < 180");
});
