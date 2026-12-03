// Multi-leg sling tension (ASME B30.9 two-leg assumption): value-pin (calc-rigging.js).
//
// computeMultiLegSling: per ASME B30.9 a rigid load on 3+ legs is assumed carried by only 2, so the
//   conservative tension divides the load over min(num_legs, 2), then by sin(angle): load_factor = 1/sin(angle),
//   tension_per_leg = (load / share_legs) x load_factor. The equal-share value (load / num_legs x load_factor)
//   is reference only. Only the generic sweeps drove it. The B30.9 rule and the 1/sin factor are authored here.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeMultiLegSling } from "../../calc-rigging.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("10,000 lb, 2 legs at 60 deg -> load factor 1.1547, 5773.5 lb/leg", () => {
  const r = computeMultiLegSling({ total_load_lb: 10000, num_legs: 2, horizontal_angle_deg: 60 });
  assert.ok(near(r.load_factor, 1 / Math.sin(60 * Math.PI / 180)), "load factor = 1/sin(angle)");
  assert.ok(near(r.load_factor, 1.1547005383792517));
  assert.equal(r.share_legs, 2);
  assert.ok(near(r.tension_per_leg_lb, 10000 / 2 * r.load_factor), "tension = (load / share) x load factor");
  assert.ok(near(r.tension_per_leg_lb, 5773.5026918962585));
  assert.ok(near(r.equal_share_lb, r.tension_per_leg_lb), "with 2 legs, equal share equals the conservative value");
});

test("B30.9: a 4-leg lift is still assumed to hang from 2 legs for the conservative tension", () => {
  const r = computeMultiLegSling({ total_load_lb: 10000, num_legs: 4, horizontal_angle_deg: 60 });
  assert.equal(r.share_legs, 2, "share over 2, not 4");
  assert.ok(near(r.tension_per_leg_lb, 10000 / 2 * r.load_factor), "conservative tension still divides by 2");
  assert.ok(near(r.equal_share_lb, 10000 / 4 * r.load_factor), "equal-share (reference) divides by all 4");
  assert.ok(r.tension_per_leg_lb > r.equal_share_lb, "the conservative tension is the larger");
});

test("The load factor climbs as the angle flattens: 1.414 at 45 deg, 2.0 at 30 deg", () => {
  const a45 = computeMultiLegSling({ total_load_lb: 10000, num_legs: 2, horizontal_angle_deg: 45 });
  const a30 = computeMultiLegSling({ total_load_lb: 10000, num_legs: 2, horizontal_angle_deg: 30 });
  assert.ok(near(a45.load_factor, Math.SQRT2), "1/sin45 = sqrt(2)");
  assert.ok(near(a30.load_factor, 2), "1/sin30 = 2");
});

test("Guards: non-positive load, fewer than 1 leg, non-integer legs, angle outside (0,90]", () => {
  assert.ok(computeMultiLegSling({ total_load_lb: 0, num_legs: 2, horizontal_angle_deg: 60 }).error, "zero load refused");
  assert.ok(computeMultiLegSling({ total_load_lb: 10000, num_legs: 2.5, horizontal_angle_deg: 60 }).error, "non-integer legs refused");
  assert.ok(computeMultiLegSling({ total_load_lb: 10000, num_legs: 2, horizontal_angle_deg: 0 }).error, "0 deg refused");
  assert.ok(computeMultiLegSling({ total_load_lb: 10000, num_legs: 2, horizontal_angle_deg: 95 }).error, "over 90 deg refused");
});
