// Wireless free-space path loss: value-pin (calc-lowvoltage.js).
//
// computeWirelessFspl: Friis / ITU-R P.525. FSPL(dB) = 32.44 + 20 log10(d_km) + 20 log10(f_MHz)
//   (32.44 for km and MHz); Pr = Pt + Gt + Gr - FSPL. Loss climbs 6 dB per doubling of d or f.
//   Only the generic sweeps drove it. Values authored from the Friis equation, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeWirelessFspl as compute } from "../../calc-lowvoltage.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("1 km, 2.4 GHz, 20 dBm radio, 12 dBi antennas each end", () => {
  const r = compute({ distance_km: 1, frequency_mhz: 2400, tx_power_dbm: 20, tx_gain_dbi: 12, rx_gain_dbi: 12 });
  assert.ok(near(r.fspl_db, 32.44 + 20 * Math.log10(1) + 20 * Math.log10(2400)), "100.04 dB");
  assert.ok(near(r.rx_power_dbm, 20 + 12 + 12 - r.fspl_db), "-56.04 dBm received");
});

test("Doubling the distance adds 6.02 dB of path loss", () => {
  const a = compute({ distance_km: 1, frequency_mhz: 2400, tx_power_dbm: 20 });
  const b = compute({ distance_km: 2, frequency_mhz: 2400, tx_power_dbm: 20 });
  assert.ok(near(b.fspl_db - a.fspl_db, 20 * Math.log10(2)), "6.02 dB per octave");
});

test("Guards: non-positive distance, frequency", () => {
  assert.ok(compute({ distance_km: 0, frequency_mhz: 2400 }).error, "distance positive");
  assert.ok(compute({ distance_km: 1, frequency_mhz: 0 }).error, "frequency positive");
});
