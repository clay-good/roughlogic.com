// Opaque-envelope conduction cooling load: value-pin (calc-hvacsystems.js).
//
// computeEnvelopeConductionLoad: Q = U * A * CLTD (ASHRAE/ACCA Manual J). Only the generic sweeps drove
//   it. Values authored from the Manual J relation, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeEnvelopeConductionLoad as compute } from "../../calc-hvacsystems.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("U 0.05, A 200 ft^2, CLTD 40 F -> 400 Btu/h", () => {
  const r = compute({ area_ft2: 200, u_factor: 0.05, cltd_f: 40 });
  assert.ok(near(r.q_cond, 0.05 * 200 * 40), "Q = U A CLTD");
});

test("Load scales linearly with the CLTD", () => {
  const a = compute({ area_ft2: 200, u_factor: 0.05, cltd_f: 20 });
  const b = compute({ area_ft2: 200, u_factor: 0.05, cltd_f: 40 });
  assert.ok(near(b.q_cond, 2 * a.q_cond), "double CLTD -> double load");
});

test("Guards: non-positive area or U-factor", () => {
  assert.ok(compute({ area_ft2: 0, u_factor: 0.05, cltd_f: 40 }).error, "zero area");
  assert.ok(compute({ area_ft2: 200, u_factor: 0, cltd_f: 40 }).error, "zero U");
});
