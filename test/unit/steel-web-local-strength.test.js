// Concentrated-force web checks (AISC 360-22 J10): value-pin (calc-steel.js).
//
// computeSteelWebLocalStrength: J10.2 web local yielding Rn = Fy tw (5k + lb) interior / (2.5k + lb) end;
//   J10.3 web crippling Rn = 0.80 tw^2 [1 + 3(lb/d)(tw/tf)^1.5] sqrt(E Fy tf/tw) interior (E = 29,000 ksi).
//   phi 1.00/Omega 1.50 (yielding), phi 0.75/Omega 2.00 (crippling). Only the generic sweeps drove it. The
//   checks are authored here from AISC, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSteelWebLocalStrength as compute } from "../../calc-steel.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const E = 29000;

test("Fy 50, tw 0.34, tf 0.56, k 1.12, d 10, lb 3.5, interior -> Rn 154.7 yielding, 213.9 crippling", () => {
  const r = compute({ fy: 50, tw: 0.34, tf: 0.56, k_in: 1.12, d_in: 10, lb_in: 3.5, location: "interior" });
  assert.ok(near(r.wly_rn, 50 * 0.34 * (5 * 1.12 + 3.5)), "Fy tw (5k + lb) = 154.7 kip");
  const lbd = 3.5 / 10;
  const wc = 0.80 * 0.34 ** 2 * (1 + 3 * lbd * Math.pow(0.34 / 0.56, 1.5)) * Math.sqrt(E * 50 * 0.56 / 0.34);
  assert.ok(near(r.wc_rn, wc), "0.80 tw^2 [1+3(lb/d)(tw/tf)^1.5] sqrt(E Fy tf/tw) = 213.9 kip");
  assert.ok(near(r.wly_asd, r.wly_rn / 1.50), "Omega 1.50 yielding");
  assert.ok(near(r.wc_asd, r.wc_rn / 2.00), "Omega 2.00 crippling");
  assert.ok(near(r.lrfd_kip, Math.min(1.00 * r.wly_rn, 0.75 * r.wc_rn)), "LRFD min = 154.7 (yielding governs)");
  assert.match(r.asd_governs, /yielding governs \(ASD\)/);
});

test("An end location halves the crippling lead coefficient and uses (2.5k + lb) for yielding", () => {
  const end = compute({ fy: 50, tw: 0.34, tf: 0.56, k_in: 1.12, d_in: 10, lb_in: 3.5, location: "end" });
  assert.ok(near(end.wly_rn, 50 * 0.34 * (2.5 * 1.12 + 3.5)), "end yielding uses 2.5k");
  const interior = compute({ fy: 50, tw: 0.34, tf: 0.56, k_in: 1.12, d_in: 10, lb_in: 3.5, location: "interior" });
  assert.ok(end.wc_rn < interior.wc_rn, "0.40 vs 0.80 lead coefficient at an end");
});

test("Guards: non-positive geometry, bad location", () => {
  assert.ok(compute({ fy: 50, tw: 0, tf: 0.56, k_in: 1.12, d_in: 10, lb_in: 3.5 }).error, "zero tw refused");
  assert.ok(compute({ fy: 50, tw: 0.34, tf: 0.56, k_in: 1.12, d_in: 10, lb_in: 3.5, location: "middle" }).error, "bad location refused");
});
