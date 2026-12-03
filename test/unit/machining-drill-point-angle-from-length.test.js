// Drill included point angle from the tip (point) length: value-pin (calc-machining.js).
//
// computeDrillPointAngleFromLength: the included point angle = 2 x atan( (D/2) / point length ), the
//   inverse of point length = (D/2) / tan(angle/2); the standard 118-deg point runs about 0.3 x D. A
//   point over ~135.5 deg is a blunt flat point, under 90 deg a steep one. Only the generic sweeps drove
//   it. The right-triangle point geometry is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeDrillPointAngleFromLength as compute } from "../../calc-machining.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("0.5 in drill, 0.15 in tip -> 118.07 deg included, 59.04 deg half, 0.30 x diameter", () => {
  const r = compute({ diameter_in: 0.5, point_length_in: 0.15 });
  const half = (Math.atan((0.5 / 2) / 0.15) * 180) / Math.PI;
  assert.ok(near(r.half_angle_deg, half), "atan((D/2)/L)");
  assert.ok(near(r.point_angle_deg, 2 * half), "included = 2 x half");
  assert.ok(near(r.point_angle_deg, 118.0723, 1e-4), "~118 deg standard point");
  assert.ok(near(r.length_per_diameter, 0.3), "0.15 / 0.5");
});

test("A short tip is a blunt (over ~135.5 deg) point; a long tip is a steep (under 90 deg) point", () => {
  const blunt = compute({ diameter_in: 1.0, point_length_in: 0.1 });
  assert.ok(near(blunt.point_angle_deg, 2 * (Math.atan(5) * 180) / Math.PI), "2 x atan(5) = 157.4 deg");
  assert.ok(blunt.notes.some((n) => /blunt/.test(n)), "over 135.5 deg warned blunt");
  const steep = compute({ diameter_in: 0.5, point_length_in: 0.5 });
  assert.ok(near(steep.point_angle_deg, 2 * (Math.atan(0.5) * 180) / Math.PI), "2 x atan(0.5) = 53.1 deg");
  assert.ok(steep.notes.some((n) => /steep/.test(n)), "under 90 deg warned steep");
});

test("Guards: non-positive diameter or point length", () => {
  assert.ok(compute({ diameter_in: 0, point_length_in: 0.15 }).error, "zero diameter refused");
  assert.ok(compute({ diameter_in: 0.5, point_length_in: 0 }).error, "zero point length refused");
});
