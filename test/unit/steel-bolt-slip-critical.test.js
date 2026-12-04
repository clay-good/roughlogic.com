// Slip resistance of a pretensioned bolt (AISC 360-22 J3.9): value-pin (calc-steel.js).
//
// computeSteelBoltSlipCritical: Rn = mu Du hf Tb ns per bolt; phi = 1.00 (LRFD), Omega = 1.50 (ASD) for
//   standard holes; totals multiply by the bolt count n. Only the generic sweeps drove it. The relation is
//   authored here from AISC, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSteelBoltSlipCritical as compute } from "../../calc-steel.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Class A mu 0.30, Tb 28 kip, 2 slip planes, 4 bolts -> 18.98 kip/bolt, 75.94 LRFD, 50.62 ASD total", () => {
  const r = compute({ mu: 0.30, tb_kip: 28, ns: 2, n: 4, hf: 1.0, du: 1.13 });
  assert.ok(near(r.rn_bolt_kip, 0.30 * 1.13 * 1.0 * 28 * 2), "mu Du hf Tb ns");
  assert.ok(near(r.asd_bolt_kip, (0.30 * 1.13 * 1.0 * 28 * 2) / 1.50), "Omega = 1.50");
  assert.ok(near(r.lrfd_bolt_kip, 0.30 * 1.13 * 1.0 * 28 * 2), "phi = 1.00");
  assert.ok(near(r.lrfd_total_kip, 4 * (0.30 * 1.13 * 1.0 * 28 * 2)), "x 4 bolts");
  assert.ok(near(r.asd_total_kip, 4 * (0.30 * 1.13 * 1.0 * 28 * 2) / 1.50));
});

test("Class B (mu 0.50) gives more slip resistance than Class A (0.30)", () => {
  const a = compute({ mu: 0.30, tb_kip: 28, ns: 1, n: 1 }).rn_bolt_kip;
  const b = compute({ mu: 0.50, tb_kip: 28, ns: 1, n: 1 }).rn_bolt_kip;
  assert.ok(near(b / a, 0.50 / 0.30), "scales linearly with mu");
});

test("Guards: mu out of (0,1], non-integer slip planes, non-positive Tb", () => {
  assert.ok(compute({ mu: 1.5, tb_kip: 28 }).error, "mu>1 refused");
  assert.ok(compute({ mu: 0.30, tb_kip: 28, ns: 1.5 }).error, "fractional slip planes refused");
  assert.ok(compute({ mu: 0.30, tb_kip: 0 }).error, "zero Tb refused");
});
