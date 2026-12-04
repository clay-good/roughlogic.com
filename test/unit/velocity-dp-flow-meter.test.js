// Liquid DP flow meter (orifice equation): value-pin (calc-velocity.js).
//
// computeDpFlowMeter: Q = Cd A2 sqrt(2 dP / (rho (1 - beta^4))), beta = bore/pipe ID. Flow tracks the
//   square root of dP. Authored from the incompressible orifice relation (ISO 5167), not the code. Only
//   the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeDpFlowMeter as compute } from "../../calc-velocity.js";

const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("2 in bore in a 4 in line, 1 psi dP, Cd 0.61, water", () => {
  const r = compute({ pipe_id_in: 4, bore_in: 2, dp_psi: 1, cd: 0.61, fluid_density_lb_ft3: 62.4, cd_mode: "entered" });
  assert.ok(near(r.beta_ratio, 0.5), "2/4");
  // reproduce the orifice equation in SI and convert
  const D_m = 4 * 0.0254, d_m = 2 * 0.0254;
  const A2 = Math.PI / 4 * d_m * d_m, beta = 0.5;
  const dp_pa = 1 * 6894.757293168361, rho = 62.4 * (0.45359237 / 0.3048 ** 3);
  const q = 0.61 * A2 * Math.sqrt(2 * dp_pa / (rho * (1 - beta ** 4)));
  assert.ok(near(r.flow_gpm, q * 15850.323), "~75.17 gpm");
  assert.ok(near(r.cd_used, 0.61));
  assert.equal(r.cd_computed, false);
});

test("flow tracks the square root of dP: 4x dP is 2x flow", () => {
  const a = compute({ pipe_id_in: 4, bore_in: 2, dp_psi: 1, cd: 0.61, cd_mode: "entered" });
  const b = compute({ pipe_id_in: 4, bore_in: 2, dp_psi: 4, cd: 0.61, cd_mode: "entered" });
  assert.ok(near(b.flow_gpm, 2 * a.flow_gpm), "sqrt(4) = 2");
});
