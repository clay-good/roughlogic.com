// ACI 318-19 concrete elastic modulus: value-pin (calc-concrete.js).
//
// computeConcreteElasticModulus is ACI 318-19 19.2.2.1: the general
// Ec = wc^1.5 * 33 * sqrt(f'c) psi (valid 90 <= wc <= 160 pcf) and the
// normalweight shortcut Ec = 57000 * sqrt(f'c). Only the generic bounds sweeps
// drove it; no test pinned the values. They are the ACI 19.2.2.1 equations, not
// read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeConcreteElasticModulus } from "../../calc-concrete.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("General Ec = wc^1.5 * 33 * sqrt(f'c) and the 57000 sqrt(f'c) normalweight shortcut", () => {
  const r = computeConcreteElasticModulus({ fc_psi: 4000, wc_pcf: 145 });
  assert.ok(near(r.ec_psi, Math.pow(145, 1.5) * 33 * Math.sqrt(4000)), "general Ec");
  assert.ok(Math.abs(r.ec_psi - 3644000) < 1000, `~3,644,000 psi, got ${r.ec_psi}`);
  assert.ok(near(r.ec_ksi, r.ec_psi / 1000), "ksi conversion");
  assert.ok(near(r.ec_normal_psi, 57000 * Math.sqrt(4000)), "normalweight shortcut");
  assert.ok(Math.abs(r.ec_normal_psi - 3605000) < 1000, `~3,605,000 psi, got ${r.ec_normal_psi}`);
  assert.equal(r.out_of_band, false, "145 pcf is in the valid band");
});

test("Ec scales with the square root of f'c", () => {
  const b = computeConcreteElasticModulus({ fc_psi: 4000, wc_pcf: 145 });
  const q = computeConcreteElasticModulus({ fc_psi: 16000, wc_pcf: 145 });
  assert.ok(near(q.ec_psi, 2 * b.ec_psi), "4x f'c -> 2x Ec");
});

test("A lightweight deck is less stiff than normalweight at the same strength", () => {
  const light = computeConcreteElasticModulus({ fc_psi: 4000, wc_pcf: 110 });
  assert.ok(light.ec_psi < light.ec_normal_psi, "lower wc -> lower Ec");
  assert.equal(light.out_of_band, false, "110 pcf still in band");
});

test("Unit weight outside 90-160 pcf is flagged", () => {
  assert.equal(computeConcreteElasticModulus({ fc_psi: 4000, wc_pcf: 80 }).out_of_band, true, "wc < 90");
  assert.equal(computeConcreteElasticModulus({ fc_psi: 4000, wc_pcf: 170 }).out_of_band, true, "wc > 160");
});

test("Invalid inputs are refused", () => {
  assert.ok(computeConcreteElasticModulus({ fc_psi: 0, wc_pcf: 145 }).error, "f'c <= 0");
  assert.ok(computeConcreteElasticModulus({ fc_psi: 4000, wc_pcf: 0 }).error, "wc <= 0");
});
