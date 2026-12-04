// Curve deflection-angle stakeout: value-pin (calc-civil.js).
//
// computeCurveDeflectionStakeout: deflection from the PC = l/(2R) (rad); sub-chord = 2 R sin(l/2R); arc
//   definition D = 5729.58/R. Only the generic sweeps drove it. The method is authored here, not read from
//   the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCurveDeflectionStakeout as compute } from "../../calc-civil.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("R 1000 ft, 200 ft arc from the PC -> 5.730 deg deflection, 199.667 ft chord, D 5.730", () => {
  const r = compute({ mode: "radius", radius_ft: 1000, arc_length_ft: 200 });
  const dr = 200 / (2 * 1000);
  assert.ok(near(r.deflection_deg, dr * 180 / Math.PI), "l/(2R) in degrees");
  assert.ok(near(r.chord_ft, 2 * 1000 * Math.sin(dr)), "2 R sin(delta) = 199.667 ft");
  assert.ok(near(r.degree_of_curve, 5729.58 / 1000), "arc-definition D");
});

test("Degree mode derives the radius from D = 5729.58 / R", () => {
  const r = compute({ mode: "degree", degree_of_curve: 5.72958, arc_length_ft: 200 });
  assert.ok(near(r.radius_ft, 5729.58 / 5.72958), "R from D");
  assert.ok(near(r.radius_ft, 1000, 1e-3), "~1000 ft");
});

test("Guards: arc longer than a half circle, non-positive arc/radius", () => {
  assert.ok(compute({ mode: "radius", radius_ft: 1000, arc_length_ft: 4000 }).error, "arc > pi R refused");
  assert.ok(compute({ mode: "radius", radius_ft: 0, arc_length_ft: 200 }).error, "zero radius refused");
});
