// ACI 318-19 doubly-reinforced cracked transformed inertia: value-pin
// (calc-concrete.js).
//
// computeConcreteCrackedInertiaDoubly is the elastic cracked-section analysis of
// a doubly-reinforced rectangular beam: the neutral axis kd solves
// b*kd^2/2 + (n-1)*As'*(kd-d') = n*As*(d-kd), and
// Icr = b*kd^3/3 + (n-1)*As'*(kd-d')^2 + n*As*(d-kd)^2, with n = Es/Ec and
// Ec = 57000*sqrt(f'c) (ACI 19.2.2.1). Only the generic bounds sweeps drove it;
// no test pinned the values. These are the standard cracked-section equations
// (Wight & MacGregor / PCA Notes), not read from the code; the equilibrium
// identity is checked independently of the code's solution path.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeConcreteCrackedInertiaDoubly } from "../../calc-concrete.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const Es = 29000000;

test("n and Ec follow ACI 19.2.2.1 (normalweight)", () => {
  const r = computeConcreteCrackedInertiaDoubly({ b_in: 12, d_in: 17.5, as_in2: 3.0, fc_psi: 4000, asp_in2: 1.0, dp_in: 2.5 });
  assert.ok(near(r.ec_psi, 57000 * Math.sqrt(4000)), "Ec = 57000 sqrt(f'c)");
  assert.ok(near(r.n, Es / r.ec_psi), "n = Es/Ec");
  assert.ok(Math.abs(r.n - 8.044) < 0.01, `n ~8.04, got ${r.n}`);
});

test("The neutral axis kd satisfies the transformed-area equilibrium", () => {
  const r = computeConcreteCrackedInertiaDoubly({ b_in: 12, d_in: 17.5, as_in2: 3.0, fc_psi: 4000, asp_in2: 1.0, dp_in: 2.5 });
  const n = r.n, kd = r.kd_in;
  // b kd^2/2 + (n-1) As'(kd-d') - n As(d-kd) = 0
  const residual = 12 * kd * kd / 2 + (n - 1) * 1.0 * (kd - 2.5) - n * 3.0 * (17.5 - kd);
  assert.ok(Math.abs(residual) < 1e-6, `equilibrium residual ~0, got ${residual}`);
  assert.ok(Math.abs(kd - 6.350) < 0.01, `kd ~6.35 in, got ${kd}`);
});

test("Icr matches the transformed cracked-section sum", () => {
  const r = computeConcreteCrackedInertiaDoubly({ b_in: 12, d_in: 17.5, as_in2: 3.0, fc_psi: 4000, asp_in2: 1.0, dp_in: 2.5 });
  const n = r.n, kd = r.kd_in;
  const icr = 12 * Math.pow(kd, 3) / 3 + (n - 1) * 1.0 * Math.pow(kd - 2.5, 2) + n * 3.0 * Math.pow(17.5 - kd, 2);
  assert.ok(near(r.icr_in4, icr), "Icr = b kd^3/3 + (n-1)As'(kd-d')^2 + n As(d-kd)^2");
  assert.ok(Math.abs(r.icr_in4 - 4130) < 10, `Icr ~4130 in^4, got ${r.icr_in4}`);
});

test("With As' = 0 the equilibrium reduces to the singly-reinforced form", () => {
  const r = computeConcreteCrackedInertiaDoubly({ b_in: 12, d_in: 17.5, as_in2: 3.0, fc_psi: 4000, asp_in2: 0 });
  const n = r.n, kd = r.kd_in;
  // b kd^2/2 = n As (d - kd)
  assert.ok(Math.abs(12 * kd * kd / 2 - n * 3.0 * (17.5 - kd)) < 1e-6, "singly-reinforced neutral axis");
});

test("Compression steel raises the neutral axis (smaller kd) and stiffens the cracked section", () => {
  const none = computeConcreteCrackedInertiaDoubly({ b_in: 12, d_in: 17.5, as_in2: 3.0, fc_psi: 4000, asp_in2: 0 });
  const doubly = computeConcreteCrackedInertiaDoubly({ b_in: 12, d_in: 17.5, as_in2: 3.0, fc_psi: 4000, asp_in2: 1.0, dp_in: 2.5 });
  // adding compression-side transformed area moves the neutral axis up toward
  // the compression face, so kd decreases, while the extra area raises Icr
  assert.ok(doubly.kd_in < none.kd_in, "As' raises the neutral axis -> smaller kd");
  assert.ok(doubly.icr_in4 > none.icr_in4, "As' raises Icr");
});

test("Invalid inputs are refused", () => {
  assert.ok(computeConcreteCrackedInertiaDoubly({ b_in: 0, d_in: 17.5, as_in2: 3.0, fc_psi: 4000 }).error, "b <= 0");
  assert.ok(computeConcreteCrackedInertiaDoubly({ b_in: 12, d_in: 17.5, as_in2: 0, fc_psi: 4000 }).error, "As <= 0");
  assert.ok(computeConcreteCrackedInertiaDoubly({ b_in: 12, d_in: 17.5, as_in2: 3.0, fc_psi: 4000, asp_in2: 1.0, dp_in: 20 }).error, "d' >= d");
  assert.ok(computeConcreteCrackedInertiaDoubly({ b_in: 12, d_in: 17.5, as_in2: 3.0, fc_psi: 0 }).error, "f'c <= 0");
});
