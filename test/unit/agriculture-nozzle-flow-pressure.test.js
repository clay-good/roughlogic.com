// Spray-nozzle flow vs pressure (square-root law): value-pin (calc-agriculture.js).
//
// computeNozzleFlowPressure: flow scales with the square root of pressure, new_gpm = rated_gpm x
//   sqrt(new_psi/rated_psi); to hit a target flow, req_psi = rated_psi x (target/rated)^2. Flat-fan
//   tips run roughly 15-60 psi. Only the generic sweeps drove it. The relation is authored here, not
//   read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeNozzleFlowPressure as compute } from "../../calc-agriculture.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("0.4 gpm tip rated at 40 psi, run at 60 psi -> 0.4 sqrt(1.5) = 0.4899 gpm", () => {
  const r = compute({ rated_gpm: 0.4, rated_psi: 40, new_psi: 60 });
  assert.ok(near(r.new_gpm, 0.4 * Math.sqrt(60 / 40)), "rated x sqrt(new/rated)");
  assert.ok(near(r.new_gpm, 0.489898, 1e-5), "~0.490 gpm");
  assert.equal(r.req_psi, null, "no target flow given -> no required pressure");
});

test("Required pressure for a target flow, flagged outside the 15-60 psi band", () => {
  const r = compute({ rated_gpm: 0.4, rated_psi: 40, new_psi: 40, target_gpm: 0.5 });
  assert.ok(near(r.req_psi, 40 * Math.pow(0.5 / 0.4, 2)), "rated_psi (target/rated)^2 = 62.5");
  assert.ok(near(r.req_psi, 62.5), "62.5 psi");
  assert.equal(r.req_psi_in_band, false, "62.5 psi is above the 60 psi band");
  const inband = compute({ rated_gpm: 0.4, rated_psi: 40, new_psi: 40, target_gpm: 0.42 });
  assert.equal(inband.req_psi_in_band, true, "44.1 psi is inside 15-60");
});

test("Guards: rated flow, rated pressure, operating pressure all positive", () => {
  assert.ok(compute({ rated_gpm: 0, rated_psi: 40, new_psi: 60 }).error, "zero rated flow refused");
  assert.ok(compute({ rated_gpm: 0.4, rated_psi: 0, new_psi: 60 }).error, "zero rated pressure refused");
  assert.ok(compute({ rated_gpm: 0.4, rated_psi: 40, new_psi: 0 }).error, "zero operating pressure refused");
});
