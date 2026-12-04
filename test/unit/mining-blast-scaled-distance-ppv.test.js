// Blast scaled-distance PPV: value-pin (calc-mining.js).
//
// computeBlastScaledDistancePPV: USBM RI 8507 / OSMRE. SD = distance / sqrt(charge per delay);
//   PPV = K x SD^-b; max charge for a required scaled distance = (distance / SD_req)^2;
//   compliant distance = sqrt(charge) x (K/limit)^(1/b). Only the generic sweeps drove it.
//   Values authored from the relations, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeBlastScaledDistancePPV as compute } from "../../calc-mining.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("1200 ft, 340 lb per delay, K=242 b=1.6", () => {
  const r = compute({ distance_ft: 1200, charge_per_delay_lb: 340, site_k: 242, site_b: 1.6, ppv_limit_in_s: 1, required_scaled_distance: 55 });
  assert.ok(near(r.scaled_distance, 1200 / Math.sqrt(340)), "SD 65.08");
  assert.ok(near(r.predicted_ppv_in_s, 242 * Math.pow(1200 / Math.sqrt(340), -1.6)), "PPV from K SD^-b");
  assert.ok(near(r.max_charge_lb, Math.pow(1200 / 55, 2)), "max charge 476 lb");
  assert.ok(near(r.compliant_distance_ft, Math.sqrt(340) * Math.pow(242 / 1, 1 / 1.6)), "compliant distance");
  assert.equal(r.ppv_ok, true);
  assert.equal(r.sd_ok, true);
});

test("Scaled distance is distance over sqrt of charge per delay, not per shot", () => {
  const r = compute({ distance_ft: 1000, charge_per_delay_lb: 100, site_k: 242, site_b: 1.6, ppv_limit_in_s: 1, required_scaled_distance: 55 });
  assert.ok(near(r.scaled_distance, 1000 / Math.sqrt(100)), "SD = 100");
});

test("Guards: non-positive distance, charge", () => {
  assert.ok(compute({ distance_ft: 0, charge_per_delay_lb: 340 }).error, "distance positive");
  assert.ok(compute({ distance_ft: 1200, charge_per_delay_lb: 0 }).error, "charge positive");
});
