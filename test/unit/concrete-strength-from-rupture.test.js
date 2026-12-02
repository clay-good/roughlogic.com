// ACI 318-19 strength from modulus of rupture: value-pin (calc-concrete.js).
//
// computeConcreteStrengthFromRupture inverts ACI 318-19 19.2.3.1
// fr = 7.5*lambda*sqrt(f'c) for the strength: f'c = (fr/(7.5*lambda))^2. Only
// the generic bounds sweeps drove it; no test pinned the values. The round-trip
// feeds the forward computeConcreteModulusOfRupture, so the pin is anchored to
// the ACI 19.2.3.1 equation, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeConcreteStrengthFromRupture, computeConcreteModulusOfRupture } from "../../calc-concrete.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("f'c = (fr / (7.5 lambda))^2", () => {
  const r = computeConcreteStrengthFromRupture({ fr_psi: 474.342, lambda: 1.0 });
  assert.ok(near(r.fc_psi, Math.pow(474.342 / (7.5 * 1.0), 2)), "inverse formula");
  assert.ok(Math.abs(r.fc_psi - 4000) < 1, `~4000 psi, got ${r.fc_psi}`);
  assert.ok(near(r.fc_ksi, r.fc_psi / 1000), "ksi conversion");
  assert.equal(r.out_of_band, false, "lambda 1.0 in band");
});

test("Round-trips with the forward modulus-of-rupture tile", () => {
  for (const fc of [3000, 5000, 8000]) {
    const fr = computeConcreteModulusOfRupture({ fc_psi: fc, lambda: 1.0 }).fr_psi;
    const back = computeConcreteStrengthFromRupture({ fr_psi: fr, lambda: 1.0 });
    assert.ok(Math.abs(back.fc_psi - fc) < 1e-6, `fc ${fc} -> fr ${fr} -> fc ${back.fc_psi}`);
  }
});

test("Lower lambda implies a higher f'c for the same measured fr", () => {
  const nw = computeConcreteStrengthFromRupture({ fr_psi: 400, lambda: 1.0 });
  const lw = computeConcreteStrengthFromRupture({ fr_psi: 400, lambda: 0.75 });
  assert.ok(near(lw.fc_psi, Math.pow(400 / (7.5 * 0.75), 2)), "lightweight inverse");
  assert.ok(lw.fc_psi > nw.fc_psi, "same fr, lower lambda -> higher implied f'c");
});

test("Lambda below the band floor is flagged", () => {
  const r = computeConcreteStrengthFromRupture({ fr_psi: 400, lambda: 0.5 });
  assert.equal(r.out_of_band, true, "lambda < 0.75 out of band");
});

test("Invalid inputs are refused", () => {
  assert.ok(computeConcreteStrengthFromRupture({ fr_psi: 0, lambda: 1.0 }).error, "fr <= 0");
  assert.ok(computeConcreteStrengthFromRupture({ fr_psi: 400, lambda: 0 }).error, "lambda <= 0 (not defaulted to 1.0)");
  assert.ok(computeConcreteStrengthFromRupture({ fr_psi: 400, lambda: 1.5 }).error, "lambda > 1.0");
});
