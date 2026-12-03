// Detention basin volume (inverse of detention time): value-pin (calc-water.js).
//
// computeDetentionBasinVolume: sizing a contact/flocculation/sedimentation basin to a target time is
//   volume = target minutes x flow; the ft^3 form divides gallons by 7.48052 (= 1728/231). Only the
//   generic sweeps drove it. The time x flow product and the gal->ft^3 conversion are authored here
//   from the relation, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeDetentionBasinVolume } from "../../calc-water.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("120 min at 350 gpm -> 42,000 gal, ~5,614.8 ft^3, 2 hours", () => {
  const r = computeDetentionBasinVolume({ target_minutes: 120, flow_gpm: 350 });
  assert.ok(near(r.tank_volume_gal, 42000), "120 x 350");
  assert.ok(near(r.tank_volume_ft3, 42000 / (1728 / 231)), "gal / 7.48052");
  assert.ok(near(r.hours, 2), "120 / 60");
});

test("Volume scales linearly with time and flow", () => {
  const base = computeDetentionBasinVolume({ target_minutes: 30, flow_gpm: 100 });
  const twice = computeDetentionBasinVolume({ target_minutes: 60, flow_gpm: 100 });
  assert.ok(near(twice.tank_volume_gal, 2 * base.tank_volume_gal), "double the time, double the volume");
  assert.ok(near(base.tank_volume_gal, 3000), "30 x 100");
});

test("Guards: non-positive time or flow", () => {
  assert.ok(computeDetentionBasinVolume({ target_minutes: 0, flow_gpm: 350 }).error, "zero time refused");
  assert.ok(computeDetentionBasinVolume({ target_minutes: 120, flow_gpm: 0 }).error, "zero flow refused");
});
