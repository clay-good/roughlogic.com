// Elastic-settlement allowable pressure: value-pin (calc-geotech.js).
//
// computeElasticSettlementAllowablePressure: inverse of Se = q B (1 - nu^2) Is / Es, so the pressure that
//   just reaches a settlement limit is q = Se Es / (B (1 - nu^2) Is) (Se in feet = limit_in/12). Only the
//   generic sweeps drove it. The inverse relation is authored here (Bowles) and checked for round-trip
//   consistency with the forward settlement, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeElasticSettlementAllowablePressure as compute, computeSoilSettlementElastic as forward } from "../../calc-geotech.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("1 in limit, B 6 ft, Es 250 ksf -> 4.653 ksf (4653 psf); round-trips to 1 in", () => {
  const r = compute({ settlement_limit_in: 1, b_ft: 6, es_ksf: 250, nu: 0.3, is_f: 0.82 });
  assert.ok(near(r.allowable_pressure_ksf, (1 / 12 * 250) / (6 * (1 - 0.09) * 0.82)), "Se Es / (B (1-nu^2) Is)");
  assert.ok(near(r.allowable_pressure_ksf, 4.653251, 1e-5), "~4.65 ksf");
  assert.ok(near(r.allowable_pressure_psf, r.allowable_pressure_ksf * 1000), "ksf -> psf");
  const back = forward({ q_ksf: r.allowable_pressure_ksf, b_ft: 6, es_ksf: 250, nu: 0.3, is_f: 0.82 });
  assert.ok(near(back.se_in, 1, 1e-6), "the allowable pressure gives exactly 1 in");
});

test("A wider footing drops the allowable pressure at the same settlement limit", () => {
  const narrow = compute({ settlement_limit_in: 1, b_ft: 6, es_ksf: 250 });
  const wide = compute({ settlement_limit_in: 1, b_ft: 12, es_ksf: 250 });
  assert.ok(wide.allowable_pressure_ksf < narrow.allowable_pressure_ksf, "q drops as B grows");
});

test("Guards: non-positive limit/width/modulus, Poisson's ratio at or above 0.5", () => {
  assert.ok(compute({ settlement_limit_in: 0, b_ft: 6, es_ksf: 250 }).error, "zero limit refused");
  assert.ok(compute({ settlement_limit_in: 1, b_ft: 0, es_ksf: 250 }).error, "zero width refused");
  assert.ok(compute({ settlement_limit_in: 1, b_ft: 6, es_ksf: 250, nu: 0.5 }).error, "nu 0.5 refused");
});
