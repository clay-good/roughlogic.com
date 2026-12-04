// Wireless point-to-point link budget: value-pin (calc-lowvoltage.js).
//
// computeWirelessLinkBudget: EIRP = Pt + Gt - Lcable(tx); Prx = EIRP - FSPL + Gr - Lcable(rx);
//   fade margin = Prx - Rx sensitivity; FSPL = 32.44 + 20 log10(d_km) + 20 log10(f_MHz).
//   >= 10 dB fade margin is the usual target. Only the generic sweeps drove it. Values authored
//   from the link-budget relations, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeWirelessLinkBudget as compute } from "../../calc-lowvoltage.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("20 dBm, 12 dBi + 1 dB cable each end, 1 km 2.4 GHz, -80 dBm receiver", () => {
  const r = compute({ tx_power_dbm: 20, tx_gain_dbi: 12, tx_cable_loss_db: 1, distance_km: 1, frequency_mhz: 2400, rx_gain_dbi: 12, rx_cable_loss_db: 1, rx_sensitivity_dbm: -80 });
  assert.ok(near(r.eirp_dbm, 20 + 12 - 1), "31 dBm EIRP");
  assert.ok(near(r.fspl_db, 32.44 + 20 * Math.log10(2400)), "100.04 dB FSPL");
  assert.ok(near(r.rx_power_dbm, 31 - r.fspl_db + 12 - 1), "-58.04 dBm received");
  assert.ok(near(r.fade_margin_db, r.rx_power_dbm - (-80)), "21.96 dB fade margin");
  assert.equal(r.adequate, true, ">= 10 dB");
});

test("A fade margin under 10 dB is flagged as low", () => {
  const r = compute({ tx_power_dbm: 20, tx_gain_dbi: 0, tx_cable_loss_db: 1, distance_km: 1, frequency_mhz: 2400, rx_gain_dbi: 0, rx_cable_loss_db: 1, rx_sensitivity_dbm: -80 });
  assert.ok(near(r.fade_margin_db, (20 - 1 - r.fspl_db - 1) - (-80)), "-2.04 dB margin");
  assert.equal(r.adequate, false, "below the 10 dB target");
});

test("Guards: non-positive distance, negative cable loss", () => {
  assert.ok(compute({ distance_km: 0, frequency_mhz: 2400 }).error, "distance positive");
  assert.ok(compute({ distance_km: 1, frequency_mhz: 2400, tx_cable_loss_db: -1 }).error, "cable loss non-negative");
});
