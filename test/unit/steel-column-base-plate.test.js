// AISC column base plate (LRFD bearing): value-pin (calc-steel.js).
//
// computeColumnBasePlate sizes a concentrically loaded base plate: required
// bearing area A1 = Pu/(0.65*0.85*f'c), the cantilever lengths m = (N-0.95d)/2,
// n = (B-0.80bf)/2 and n' = sqrt(d*bf)/4, the governing l = max(m,n,n'), bearing
// pressure fpu = Pu/A1, and the plate thickness tp = l*sqrt(2*Pu/(0.90*Fy*B*N)).
// Only the generic bounds sweeps drove it; no test pinned the values. They are
// the AISC base-plate design relations, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeColumnBasePlate } from "../../calc-steel.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const base = { pu_kip: 400, fc_ksi: 4, fy_ksi: 36, d_in: 9.98, bf_in: 10.0, b_in: 14, n_in: 14 };

test("Required bearing area A1 = Pu/(0.65*0.85*f'c) and the provided B*N", () => {
  const r = computeColumnBasePlate(base);
  assert.ok(near(r.a1_req, 400 / (0.65 * 0.85 * 4)), "A1 required");
  assert.ok(Math.abs(r.a1_req - 180.995) < 1e-3, `~181 in^2, got ${r.a1_req}`);
  assert.ok(near(r.a1, 14 * 14), "A1 provided = B N");
  assert.equal(r.area_ok, true, "196 >= 181, bearing OK");
  assert.ok(near(r.fpu, 400 / 196), "fpu = Pu/A1");
  assert.ok(Math.abs(r.fpu - 2.0408) < 1e-4, `~2.04 ksi, got ${r.fpu}`);
});

test("Cantilever lengths m, n, n' and the governing l", () => {
  const r = computeColumnBasePlate(base);
  assert.ok(near(r.m, (14 - 0.95 * 9.98) / 2), "m = (N - 0.95 d)/2");
  assert.ok(Math.abs(r.m - 2.2595) < 1e-4, `m ~2.26, got ${r.m}`);
  assert.ok(near(r.n, (14 - 0.80 * 10) / 2), "n = (B - 0.80 bf)/2");
  assert.equal(r.n, 3.0, "n = 3.0 in");
  assert.ok(near(r.np, Math.sqrt(9.98 * 10) / 4), "n' = sqrt(d bf)/4");
  assert.ok(Math.abs(r.np - 2.4975) < 1e-4, `n' ~2.50, got ${r.np}`);
  assert.ok(near(r.l, Math.max(r.m, r.n, r.np)), "l = max(m, n, n')");
  assert.equal(r.l, 3.0, "n governs the cantilever");
});

test("Plate thickness tp = l*sqrt(2*Pu/(0.90*Fy*B*N))", () => {
  const r = computeColumnBasePlate(base);
  assert.ok(near(r.tp, r.l * Math.sqrt(2 * 400 / (0.90 * 36 * 14 * 14))), "tp formula");
  assert.ok(Math.abs(r.tp - 1.0648) < 1e-4, `~1.06 in, got ${r.tp}`);
});

test("A plate too small for bearing is flagged", () => {
  const r = computeColumnBasePlate({ ...base, b_in: 12, n_in: 12 });
  assert.ok(near(r.a1, 144), "144 in^2 provided");
  assert.equal(r.area_ok, false, "144 < 181, bearing not OK");
});

test("Invalid inputs are refused", () => {
  assert.ok(computeColumnBasePlate({ ...base, pu_kip: 0 }).error, "Pu <= 0");
  assert.ok(computeColumnBasePlate({ ...base, n_in: 8 }).error, "N < 0.95 d");
  assert.ok(computeColumnBasePlate({ ...base, b_in: 7 }).error, "B < 0.80 bf");
});
