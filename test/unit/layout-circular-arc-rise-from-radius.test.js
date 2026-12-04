// Arc rise from chord and radius: value-pin (calc-layout.js).
//
// computeCircularArcRiseFromRadius: rise = R - sqrt(R^2 - (chord/2)^2), central angle = 2 asin((chord/2)/R),
//   arc = R*angle; the inverse of the chord+rise arc. Only the generic sweeps drove it. Values authored
//   from circle geometry, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCircularArcRiseFromRadius as compute } from "../../calc-layout.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("24 in chord, R 20 -> rise 4 in, 73.74 deg, arc 25.74 in (inverse of the chord+rise arc)", () => {
  const a = 12, R = 20;
  const rise = R - Math.sqrt(R * R - a * a), ang = 2 * Math.asin(a / R);
  const r = compute({ chord_in: 24, radius_in: 20 });
  assert.ok(near(r.rise_in, rise), "rise = R - sqrt(R^2 - (chord/2)^2) = 4");
  assert.ok(near(r.central_angle_deg, ang * 180 / Math.PI), "2 asin((chord/2)/R)");
  assert.ok(near(r.arc_length_in, R * ang), "arc = R x angle");
});

test("Chord equal to the diameter gives rise = radius (semicircle)", () => {
  const r = compute({ chord_in: 10, radius_in: 5 });
  assert.ok(near(r.rise_in, 5), "rise = R");
  assert.ok(near(r.central_angle_deg, 180), "semicircle");
});

test("Guards: chord exceeds the diameter, non-positive inputs", () => {
  assert.ok(compute({ chord_in: 30, radius_in: 10 }).error, "chord > diameter");
  assert.ok(compute({ chord_in: 0, radius_in: 20 }).error, "zero chord");
  assert.ok(compute({ chord_in: 24, radius_in: 0 }).error, "zero radius");
});
