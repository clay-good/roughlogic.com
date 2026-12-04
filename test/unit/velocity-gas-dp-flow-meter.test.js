// Compressible gas DP flow meter (ISO 5167 expansibility): value-pin (calc-velocity.js).
//
// computeGasDpFlowMeter: expansibility eps = 1 - (0.351 + 0.256 beta^4 + 0.93 beta^8)(1 - (p2/p1)^(1/k));
//   mass flow qm = (Cd/sqrt(1-beta^4)) eps (pi/4) d^2 sqrt(2 gc dP rho1), rho1 from the ideal-gas law;
//   scfm at 14.696 psia / 60 F. Authored from the ISO 5167 compressible relation, not the code. Only the
//   generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeGasDpFlowMeter as compute } from "../../calc-velocity.js";

const near = (a, b, tol = 1e-5) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("air, 2 in bore in 4 in line, 100 psia, 60 F, 1 psi dP, Cd 0.61", () => {
  const r = compute({ pipe_id_in: 4, bore_in: 2, p1_psia: 100, dp_psi: 1, temp_f: 60, gas_sg: 1.0, kappa: 1.4, cd: 0.61, cd_mode: "entered" });
  const b = 0.5, b4 = b ** 4, b8 = b ** 8, tau = 99 / 100;
  const eps = 1 - (0.351 + 0.256 * b4 + 0.93 * b8) * (1 - Math.pow(tau, 1 / 1.4));
  assert.ok(near(r.expansion_factor, eps), "~0.9973");
  assert.ok(near(r.pressure_ratio, 0.99));
  const MW = 28.9647, tR = 519.67, R = 10.7316;
  assert.ok(near(r.upstream_density_lb_ft3, 100 * MW / (R * tR)), "ideal-gas rho1");
  assert.ok(near(r.scfm, 747.5514, 1e-4), "~748 scfm");
  assert.equal(r.low_pressure_ratio, false, "0.99 >= 0.75");
});

test("a bigger dP drops the expansibility factor further below 1", () => {
  const r = compute({ pipe_id_in: 4, bore_in: 2, p1_psia: 100, dp_psi: 10, temp_f: 60, gas_sg: 1.0, kappa: 1.4, cd: 0.61, cd_mode: "entered" });
  assert.ok(r.expansion_factor < 0.98, "~0.973 at 10 psi dP");
  assert.ok(r.expansion_factor > 0.97);
});
