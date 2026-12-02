// ACI 318-19 strength from elastic modulus: value-pin (calc-concrete.js).
//
// computeConcreteStrengthFromModulus inverts ACI 318-19 19.2.2.1(a)
// Ec = wc^1.5*33*sqrt(f'c) for the strength: f'c = (Ec/(wc^1.5*33))^2, valid
// 90 <= wc <= 160 pcf. Only the generic bounds sweeps drove it; no test pinned
// the values. The round-trip feeds the forward computeConcreteElasticModulus,
// so the pin is anchored to the ACI 19.2.2.1 equation, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeConcreteStrengthFromModulus, computeConcreteElasticModulus } from "../../calc-concrete.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("f'c = (Ec / (wc^1.5 * 33))^2", () => {
  const r = computeConcreteStrengthFromModulus({ ec_psi: 3644147, wc_pcf: 145 });
  assert.ok(near(r.fc_psi, Math.pow(3644147 / (Math.pow(145, 1.5) * 33), 2)), "inverse formula");
  assert.ok(Math.abs(r.fc_psi - 4000) < 1, `~4000 psi, got ${r.fc_psi}`);
  assert.ok(near(r.fc_ksi, r.fc_psi / 1000), "ksi conversion");
  assert.equal(r.out_of_band, false, "wc 145 in band");
});

test("Round-trips with the forward elastic-modulus tile (general Ec)", () => {
  for (const fc of [3000, 5000, 8000]) {
    const ec = computeConcreteElasticModulus({ fc_psi: fc, wc_pcf: 145 }).ec_psi;
    const back = computeConcreteStrengthFromModulus({ ec_psi: ec, wc_pcf: 145 });
    assert.ok(Math.abs(back.fc_psi - fc) < 1e-6, `fc ${fc} -> Ec ${ec} -> fc ${back.fc_psi}`);
  }
});

test("Round-trips across unit weights (lightweight deck)", () => {
  const ec = computeConcreteElasticModulus({ fc_psi: 4000, wc_pcf: 110 }).ec_psi;
  const back = computeConcreteStrengthFromModulus({ ec_psi: ec, wc_pcf: 110 });
  assert.ok(Math.abs(back.fc_psi - 4000) < 1e-6, "recovers 4000 psi at wc=110");
});

test("Unit weight outside 90-160 pcf is flagged", () => {
  assert.equal(computeConcreteStrengthFromModulus({ ec_psi: 3000000, wc_pcf: 80 }).out_of_band, true, "wc < 90");
  assert.equal(computeConcreteStrengthFromModulus({ ec_psi: 3000000, wc_pcf: 170 }).out_of_band, true, "wc > 160");
});

test("Invalid inputs are refused", () => {
  assert.ok(computeConcreteStrengthFromModulus({ ec_psi: 0, wc_pcf: 145 }).error, "Ec <= 0");
  assert.ok(computeConcreteStrengthFromModulus({ ec_psi: 3000000, wc_pcf: 0 }).error, "wc <= 0");
});
