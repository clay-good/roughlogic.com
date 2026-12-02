// AISC G2.1 beam web shear: value-pin (calc-steel.js).
//
// computeSteelBeamShear is the AISC 360-22 G2.1 web shear strength:
// Aw = d*tw, Vn = 0.6*Fy*Aw*Cv1. A rolled I-shape web with Cv1 = 1.0 takes the
// G2.1(a) factors phi 1.00 / Omega 1.50; any Cv1 < 1 takes phi 0.90 / Omega 1.67.
// Only the generic bounds sweeps drove it; no test pinned the values. They are
// the AISC G2.1 relations, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSteelBeamShear } from "../../calc-steel.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const base = { fy: 50, d: 17.99, tw: 0.355, cv1: 1.0, omega_v: 1.50, vu: 0 };

test("Aw = d*tw, Vn = 0.6*Fy*Aw*Cv1; the Cv1=1 rolled web gets phi 1.00 / Omega 1.50", () => {
  const r = computeSteelBeamShear(base);
  assert.ok(near(r.aw, 17.99 * 0.355), "Aw = d tw");
  assert.ok(Math.abs(r.aw - 6.38645) < 1e-6, `~6.386 in^2, got ${r.aw}`);
  assert.ok(near(r.vn, 0.6 * 50 * r.aw * 1.0), "Vn = 0.6 Fy Aw Cv1");
  assert.ok(Math.abs(r.vn - 191.5935) < 1e-3, `~191.6 kip, got ${r.vn}`);
  assert.equal(r.omega_used, 1.50, "Omega 1.50 for Cv1 = 1");
  assert.equal(r.phi_v, 1.00, "phi 1.00 for Cv1 = 1");
  assert.ok(near(r.va, r.vn / 1.50), "Va = Vn / 1.50");
  assert.ok(near(r.phi_vn, 1.00 * r.vn), "phi Vn = Vn");
});

test("A web with Cv1 < 1 is forced to phi 0.90 / Omega 1.67", () => {
  const r = computeSteelBeamShear({ ...base, cv1: 0.8 });
  assert.ok(near(r.vn, 0.6 * 50 * r.aw * 0.8), "Vn scales with Cv1");
  assert.equal(r.omega_used, 1.67, "Omega 1.67 when Cv1 < 1");
  assert.equal(r.phi_v, 0.90, "phi 0.90 when Cv1 < 1");
  assert.ok(near(r.va, r.vn / 1.67), "Va uses Omega 1.67");
});

test("Choosing Omega 1.67 pairs with phi 0.90 even at Cv1 = 1", () => {
  const r = computeSteelBeamShear({ ...base, omega_v: 1.67 });
  assert.equal(r.omega_used, 1.67, "respects the chosen Omega");
  assert.equal(r.phi_v, 0.90, "phi 0.90 with Omega 1.67");
});

test("Utilization is reported only when a demand is given", () => {
  assert.equal(computeSteelBeamShear(base).util_asd, null, "no demand -> null");
  const r = computeSteelBeamShear({ ...base, vu: 100 });
  assert.ok(near(r.util_asd, 100 / r.va), "util = Vu / Va");
});

test("Invalid inputs are refused", () => {
  assert.ok(computeSteelBeamShear({ ...base, d: 0 }).error, "d <= 0");
  assert.ok(computeSteelBeamShear({ ...base, tw: 0 }).error, "tw <= 0");
  assert.ok(computeSteelBeamShear({ ...base, cv1: 1.2 }).error, "Cv1 > 1");
  assert.ok(computeSteelBeamShear({ ...base, omega_v: 2.0 }).error, "Omega not in G2.1");
});
