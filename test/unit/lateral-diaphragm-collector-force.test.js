import test from "node:test";
import assert from "node:assert/strict";
import { computeDiaphragmCollectorForce as compute } from "../../calc-lateral.js";

// Expected values authored from ASCE 7-22 Section 12.10.2.1: a collector gathers
// the diaphragm unit shear over its length (force = v x Lc) and, in the applicable
// seismic design categories, is designed for the Omega0 overstrength force.
const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("400 plf over a 30 ft collector, Omega0 = 2.5", () => {
  const r = compute({ unit_shear_plf: 400, collector_len_ft: 30, omega0: 2.5 });
  assert.equal(r.collector_force_lb, 400 * 30); // 12,000 lb
  assert.ok(near(r.collector_force_omega_lb, 2.5 * 400 * 30)); // 30,000 lb
  assert.equal(r.omega0, 2.5);
});
