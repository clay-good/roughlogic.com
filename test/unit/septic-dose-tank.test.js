// Septic timed-dose tank: value-pin (calc-septic.js).
//
// computeSepticDoseTank: net dose = daily flow / doses; pumped per dose = net + drainback;
//   pumped per day = that x doses. EPA/625/R-00/008 wants the dose >= 5x the distribution
//   network volume (void ratio). Authored from the dose arithmetic and the EPA 5x rule, not
//   the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSepticDoseTank as compute } from "../../calc-septic.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("400 gpd, 4 doses, 10 gal drainback, 20 gal network", () => {
  const r = compute({ daily_flow_gpd: 400, doses_per_day: 4, drainback_gal: 10, network_volume_gal: 20 });
  assert.ok(near(r.net_dose_gal, 400 / 4), "net dose = flow/doses = 100 gal");
  assert.ok(near(r.pumped_per_dose, 100 + 10), "net + drainback = 110 gal");
  assert.ok(near(r.pumped_per_day, 110 * 4), "per dose x doses = 440 gal");
  assert.ok(near(r.void_ratio, 100 / 20), "dose / network = 5.0");
  assert.equal(r.void_ratio_ok, true, "5.0 meets the EPA 5x floor");
  assert.equal(r.void_ratio_basis, "network");
});

test("a dose under 5x the network fails the void-ratio check", () => {
  const r = compute({ daily_flow_gpd: 400, doses_per_day: 4, drainback_gal: 10, network_volume_gal: 30 });
  assert.ok(near(r.void_ratio, 100 / 30), "100/30 = 3.33");
  assert.equal(r.void_ratio_ok, false, "3.33 is below 5");
});
