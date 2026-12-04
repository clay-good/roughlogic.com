// Blast airblast overpressure: value-pin (calc-mining.js).
//
// computeBlastAirblastOverpressure: airblast scales with the CUBE root of charge (a spherical
//   pressure wave), SD = distance / cbrt(charge); psi = K x SD^-b; dB = 20 log10(psi / 2.9e-9 psi
//   reference); confinement penalty adds dB (a factor of ten in pressure per 20 dB). Only the
//   generic sweeps drove it. Values authored from the relations, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeBlastAirblastOverpressure as compute } from "../../calc-mining.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("1200 ft, 340 lb, K=0.2 b=1.2, 133 dB limit, 20 dB confinement", () => {
  const r = compute({ distance_ft: 1200, charge_per_delay_lb: 340, airblast_k: 0.2, airblast_b: 1.2, limit_db: 133, confinement_penalty_db: 20 });
  assert.ok(near(r.cube_root_scaled_distance, 1200 / Math.cbrt(340)), "cube-root SD 171.9");
  assert.ok(near(r.overpressure_psi, 0.2 * Math.pow(1200 / Math.cbrt(340), -1.2)), "psi from K SD^-b");
  assert.ok(near(r.overpressure_db, 20 * Math.log10(r.overpressure_psi / 2.9e-9)), "dB vs 2.9e-9 psi ref");
  assert.ok(near(r.limit_psi, 2.9e-9 * Math.pow(10, 133 / 20)), "133 dB back to psi");
  assert.equal(r.db_ok, true);
});

test("20 dB confinement penalty is a factor of ten in pressure", () => {
  const r = compute({ distance_ft: 1200, charge_per_delay_lb: 340, airblast_k: 0.2, airblast_b: 1.2, limit_db: 133, confinement_penalty_db: 20 });
  assert.ok(near(r.vented_db, r.overpressure_db + 20), "penalty adds dB");
  assert.ok(near(r.vented_pressure_factor, 10), "20 dB = x10 pressure");
  assert.ok(near(r.vented_psi, r.overpressure_psi * 10), "psi x10");
});

test("Guards: non-positive distance, charge", () => {
  assert.ok(compute({ distance_ft: 0, charge_per_delay_lb: 340 }).error, "distance positive");
  assert.ok(compute({ distance_ft: 1200, charge_per_delay_lb: 0 }).error, "charge positive");
});
