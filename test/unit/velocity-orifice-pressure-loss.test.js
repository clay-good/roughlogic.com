// Orifice permanent pressure loss (ISO 5167-1/2): value-pin (calc-velocity.js).
//
// computeOrificePressureLoss: dW/dP = (sqrt(1 - beta^4 (1 - Cd^2)) - Cd beta^2) / (sqrt(1 - beta^4
//   (1 - Cd^2)) + Cd beta^2); permanent loss = fraction x dP; recovered = dP - loss. A smaller bore
//   loses the most. Authored from ISO 5167-1/2, not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeOrificePressureLoss as compute } from "../../calc-velocity.js";

const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

function lossFraction(beta, Cd) {
  const b4 = beta ** 4;
  const root = Math.sqrt(1 - b4 * (1 - Cd * Cd));
  const cb2 = Cd * beta * beta;
  return (root - cb2) / (root + cb2);
}

test("beta 0.5, Cd 0.61 loses about 73% of the differential", () => {
  const r = compute({ pipe_id_in: 4, bore_in: 2, dp_psi: 10, cd: 0.61 });
  assert.ok(near(r.loss_fraction, lossFraction(0.5, 0.61)), "~0.7307");
  assert.ok(near(r.permanent_loss_psi, lossFraction(0.5, 0.61) * 10), "fraction x dP");
  assert.ok(near(r.permanent_loss_inwc, lossFraction(0.5, 0.61) * 10 * 27.68), "psi to in w.c.");
  assert.ok(near(r.recovered_psi, 10 - lossFraction(0.5, 0.61) * 10));
  assert.ok(near(r.recovered_fraction, 1 - lossFraction(0.5, 0.61)));
});

test("a smaller bore loses a larger fraction", () => {
  const small = compute({ pipe_id_in: 4, bore_in: 1.2, dp_psi: 10, cd: 0.61 });
  const big = compute({ pipe_id_in: 4, bore_in: 2.8, dp_psi: 10, cd: 0.61 });
  assert.ok(small.loss_fraction > big.loss_fraction, "beta 0.3 (~90%) > beta 0.7 (~51%)");
  assert.ok(near(small.loss_fraction, lossFraction(0.3, 0.61)));
  assert.ok(near(big.loss_fraction, lossFraction(0.7, 0.61)));
});
