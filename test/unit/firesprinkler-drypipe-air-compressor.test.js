// Dry-pipe air compressor free-air CFM: value-pin (calc-firesprinkler.js).
//
// computeDrypipeAirCompressor: system ft^3 = gal/(1728/231); free-air CFM = ft^3 x (gauge/14.7)
//   spread over the NFPA 13 restore time. Authored from the free-air relation, not the code. Only the
//   generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeDrypipeAirCompressor as compute } from "../../calc-firesprinkler.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("400 gal dry system to 40 psig in 30 min needs ~4.85 CFM free air", () => {
  const r = compute({ dry_volume_gal: 400, normal_pressure_psig: 40, restore_minutes: 30 });
  assert.ok(near(r.system_ft3, 400 / (1728 / 231)), "53.47 ft^3");
  assert.ok(near(r.free_air_cfm, (400 / (1728 / 231)) * (40 / 14.7) / 30), "4.85 CFM");
});

test("Guards: nonpositive volume, nonpositive restore time", () => {
  assert.ok(compute({ dry_volume_gal: 0, normal_pressure_psig: 40, restore_minutes: 30 }).error, "volume > 0");
  assert.ok(compute({ dry_volume_gal: 400, normal_pressure_psig: 40, restore_minutes: 0 }).error, "time > 0");
});
