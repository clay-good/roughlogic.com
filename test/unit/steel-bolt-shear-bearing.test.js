// AISC J3 bolt shear and bearing/tearout: value-pin (calc-steel.js).
//
// computeBoltShearBearing is the AISC 360-22 J3 per-bolt check: bolt shear
// Rn = nplanes*Fnv*Ab, bearing cap 2.4*d*t*Fu, and tearout 1.2*lc*t*Fu at the
// edge (lc = le - dh/2) and interior (lc = s - dh), each limited by the bearing
// cap; the governing strength is the smallest. Only the generic bounds sweeps
// drove it; no test pinned the values. They are the AISC J3 equations, not read
// from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeBoltShearBearing } from "../../calc-steel.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const base = { d_in: 0.75, ab_in2: 0.4418, fnv_ksi: 54, nplanes: 1, t_in: 0.5, fu_ksi: 58, le_in: 1.5, dh_in: 0.8125, s_in: 3 };

test("Shear Rn = n*Fnv*Ab, bearing cap 2.4*d*t*Fu, edge/interior tearout 1.2*lc*t*Fu", () => {
  const r = computeBoltShearBearing(base);
  assert.ok(near(r.rn_shear, 1 * 54 * 0.4418), "shear = n Fnv Ab");
  assert.ok(Math.abs(r.rn_shear - 23.8572) < 1e-4, `~23.86 kip, got ${r.rn_shear}`);
  assert.ok(near(r.bearing_cap, 2.4 * 0.75 * 0.5 * 58), "bearing cap = 2.4 d t Fu");
  assert.ok(near(r.bearing_cap, 52.2), "52.2 kip cap");
  assert.ok(near(r.lc_edge, 1.5 - 0.8125 / 2), "lc_edge = le - dh/2");
  assert.ok(near(r.rn_edge, Math.min(1.2 * r.lc_edge * 0.5 * 58, r.bearing_cap)), "edge tearout capped at bearing");
  assert.ok(Math.abs(r.rn_edge - 38.0625) < 1e-4, `~38.06 kip, got ${r.rn_edge}`);
  assert.ok(near(r.lc_int, 3 - 0.8125), "lc_int = s - dh");
  assert.ok(near(r.rn_int, Math.min(1.2 * r.lc_int * 0.5 * 58, r.bearing_cap)), "interior tearout capped");
  assert.ok(near(r.rn_int, 52.2), "interior hits the bearing cap");
});

test("Governing strength is the smallest; here bolt shear, with phi 0.75 and Omega 2.00", () => {
  const r = computeBoltShearBearing(base);
  assert.ok(near(r.rn_gov, Math.min(r.rn_shear, r.rn_edge, r.rn_int)), "gov = min of the three");
  assert.equal(r.governed_by, "bolt shear", "bolt shear governs this detail");
  assert.ok(near(r.phi_rn, 0.75 * r.rn_gov), "LRFD phi = 0.75");
  assert.ok(near(r.rn_asd, r.rn_gov / 2.0), "ASD Omega = 2.00");
});

test("A short edge distance makes edge tearout govern", () => {
  const r = computeBoltShearBearing({ ...base, le_in: 0.75 });
  assert.ok(near(r.lc_edge, 0.75 - 0.8125 / 2), "smaller clear distance");
  assert.ok(r.rn_edge < r.rn_shear, "edge tearout is now the smallest");
  assert.ok(/edge tearout/i.test(r.governed_by), "edge tearout governs");
});

test("Zero spacing skips the interior tearout check", () => {
  const r = computeBoltShearBearing({ ...base, s_in: 0 });
  assert.equal(r.rn_int, null, "no interior check");
  assert.equal(r.lc_int, null, "no interior clear distance");
});

test("Invalid inputs are refused", () => {
  assert.ok(computeBoltShearBearing({ ...base, d_in: 0 }).error, "d <= 0");
  assert.ok(computeBoltShearBearing({ ...base, dh_in: 0.75 }).error, "dh <= d");
  assert.ok(computeBoltShearBearing({ ...base, le_in: 0.4 }).error, "edge inside half the hole");
  assert.ok(computeBoltShearBearing({ ...base, s_in: 0.5 }).error, "spacing under the hole diameter");
});
