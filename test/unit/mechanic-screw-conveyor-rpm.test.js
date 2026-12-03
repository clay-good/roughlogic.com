// Screw-conveyor speed for a target capacity (CEMA, inverse): value-pin (calc-mechanic.js).
//
// computeScrewConveyorRpm inverts the CEMA capacity method:
//   flight area = (pi/4)((D/12)^2 - (d/12)^2) ft^2
//   per-rpm capacity = area x (pitch/12) x 60 x loading ; rpm = target / per_rpm
//   a fixed 100 RPM screen flags an over-speed
// Only the generic sweeps drove it. The annular flight area, the (pitch/12) x 60 throughput,
// and the loading factor are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeScrewConveyorRpm } from "../../calc-mechanic.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("220.2 ft^3/hr, 9 in screw, 2.5 in shaft, 9 in pitch, 30% loading -> ~40 RPM", () => {
  const r = computeScrewConveyorRpm({ target_ft3_hr: 220.2, screw_diameter_in: 9, shaft_diameter_in: 2.5, pitch_in: 9, loading_fraction: 0.30 });
  const area = (Math.PI / 4) * ((9 / 12) ** 2 - (2.5 / 12) ** 2);
  assert.ok(near(r.area_ft2, area), "annular flight area = (pi/4)((D/12)^2 - (d/12)^2)");
  assert.ok(near(r.per_rpm, area * (9 / 12) * 60 * 0.30), "per-rpm = area x (pitch/12) x 60 x loading");
  assert.ok(near(r.rpm, 220.2 / r.per_rpm), "rpm = target / per_rpm");
  assert.ok(near(r.rpm, 40.007826657845484));
  assert.equal(r.over_speed, false, "40 RPM is under the fixed 100 RPM screen");
});

test("Capacity is linear in speed: double the target needs double the RPM", () => {
  const one = computeScrewConveyorRpm({ target_ft3_hr: 100, screw_diameter_in: 9, shaft_diameter_in: 2.5, pitch_in: 9, loading_fraction: 0.30 });
  const two = computeScrewConveyorRpm({ target_ft3_hr: 200, screw_diameter_in: 9, shaft_diameter_in: 2.5, pitch_in: 9, loading_fraction: 0.30 });
  assert.ok(near(two.rpm, one.rpm * 2), "throughput is linear in speed");
});

test("A high target trips the 100 RPM over-speed flag", () => {
  const r = computeScrewConveyorRpm({ target_ft3_hr: 1000, screw_diameter_in: 9, shaft_diameter_in: 2.5, pitch_in: 9, loading_fraction: 0.30 });
  assert.ok(r.rpm > 100);
  assert.equal(r.over_speed, true, "step up a screw size past the CEMA diameter limit");
});

test("Guards: non-positive target/diameter/pitch, shaft >= screw, loading out of (0,1]", () => {
  assert.ok(computeScrewConveyorRpm({ target_ft3_hr: 0, screw_diameter_in: 9, shaft_diameter_in: 2.5, pitch_in: 9, loading_fraction: 0.3 }).error, "zero target refused");
  assert.ok(computeScrewConveyorRpm({ target_ft3_hr: 220, screw_diameter_in: 9, shaft_diameter_in: 9, pitch_in: 9, loading_fraction: 0.3 }).error, "shaft = screw refused");
  assert.ok(computeScrewConveyorRpm({ target_ft3_hr: 220, screw_diameter_in: 9, shaft_diameter_in: 2.5, pitch_in: 9, loading_fraction: 1.5 }).error, "loading > 1 refused");
});
