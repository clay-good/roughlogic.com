// ACI 318-19 one-way (beam-action) shear Vc: value-pin (calc-concrete.js).
//
// computeRcOneWayShear is the ACI 318-19 Table 22.5.5.1(c) concrete shear for a
// member without minimum stirrups: Vc = [8*lambda_s*lambda*(rho_w)^(1/3)*sqrt(f'c)
// + Nu/(6 Ag)] bw d, with rho_w = As/(bw d), the size-effect factor
// lambda_s = sqrt(2/(1 + d/10)) <= 1, floored at 0 and capped at 5*lambda*sqrt(f'c),
// sqrt(f'c) capped at 100 psi, phi = 0.75. Only the generic bounds sweeps drove
// it; no test pinned the values. They are the ACI 22.5.5.1 equations, not read
// from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeRcOneWayShear } from "../../calc-concrete.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const base = { fc_psi: 4000, bw_in: 12, d_in: 16, as_in2: 1.0, vu_kip: 0, lambda: 1.0 };

test("rho_w, size-effect lambda_s, and Vc = 8 lambda_s lambda rho_w^(1/3) sqrt(f'c) bw d", () => {
  const r = computeRcOneWayShear(base);
  assert.ok(near(r.rho_w, 1.0 / (12 * 16)), "rho_w = As/(bw d)");
  assert.ok(near(r.lambda_s, Math.sqrt(2 / (1 + 16 / 10))), "lambda_s = sqrt(2/(1+d/10))");
  assert.ok(Math.abs(r.lambda_s - 0.87706) < 1e-4, `lambda_s ~0.877, got ${r.lambda_s}`);
  const sqrtfc = Math.sqrt(4000);
  assert.ok(near(r.vc_psi, 8 * r.lambda_s * 1.0 * Math.cbrt(r.rho_w) * sqrtfc), "Vc stress");
  assert.ok(Math.abs(r.vc_psi - 76.92) < 0.1, `~76.9 psi, got ${r.vc_psi}`);
  assert.ok(near(r.vc_kip, r.vc_psi * 12 * 16 / 1000), "Vc = vc bw d");
  assert.ok(Math.abs(r.vc_kip - 14.78) < 0.02, `~14.78 kip, got ${r.vc_kip}`);
  assert.ok(near(r.phi_vc_kip, 0.75 * r.vc_kip), "phi = 0.75");
});

test("The size-effect Vc is below the old 2 sqrt(f'c) rule of thumb", () => {
  const r = computeRcOneWayShear(base);
  assert.ok(near(r.vc_simplified_kip, 2 * 1.0 * Math.sqrt(4000) * 12 * 16 / 1000), "2 sqrt(f'c) bw d");
  assert.ok(Math.abs(r.vc_simplified_kip - 24.29) < 0.02, `~24.29 kip, got ${r.vc_simplified_kip}`);
  assert.ok(r.vc_kip < r.vc_simplified_kip, "deep, lightly reinforced section carries less");
});

test("lambda_s caps at 1.0 for a shallow member; sqrt(f'c) caps at 100 psi", () => {
  const shallow = computeRcOneWayShear({ ...base, d_in: 4 });
  assert.equal(shallow.lambda_s, 1.0, "lambda_s capped at 1.0 for small d");
  const strong = computeRcOneWayShear({ ...base, fc_psi: 12000 });
  // sqrt(12000) = 109.5 > 100, so Vc uses the 100 psi cap
  assert.ok(near(strong.vc_psi, 8 * strong.lambda_s * 1.0 * Math.cbrt(strong.rho_w) * 100), "sqrt(f'c) capped at 100");
});

test("The 5 sqrt(f'c) upper cap bounds a heavily reinforced shallow section", () => {
  const r = computeRcOneWayShear({ ...base, as_in2: 20, d_in: 4 });
  assert.equal(r.vc_capped, true, "raw Vc exceeds the 5 sqrt(f'c) cap");
  assert.ok(near(r.vc_psi, 5 * 1.0 * Math.sqrt(4000)), "Vc held at the cap");
});

test("Adequacy is reported against phi*Vc when a demand is given", () => {
  assert.equal(computeRcOneWayShear(base).adequate, null, "no demand -> null");
  const r = computeRcOneWayShear({ ...base, vu_kip: 5 });
  assert.equal(r.adequate, 5 <= r.phi_vc_kip, "Vu vs phi Vc");
});

test("Invalid inputs are refused", () => {
  assert.ok(computeRcOneWayShear({ ...base, fc_psi: 0 }).error, "f'c <= 0");
  assert.ok(computeRcOneWayShear({ ...base, as_in2: 0 }).error, "As <= 0");
  assert.ok(computeRcOneWayShear({ ...base, lambda: 1.5 }).error, "lambda > 1");
  assert.ok(computeRcOneWayShear({ ...base, nu_kip: 50, ag_in2: 0 }).error, "axial load without Ag");
});
