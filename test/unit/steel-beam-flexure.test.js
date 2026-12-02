// AISC F2 compact-beam plastic moment: value-pin (calc-steel.js).
//
// computeSteelBeamFlexure is the AISC 360-22 F2 nominal flexural strength of a
// compact, fully braced beam: the plastic moment Mp = Fy*Zx, converted to kip-ft
// (/12), then the ASD (Omega 1.67) and LRFD (phi 0.90) available moments. Only
// the generic bounds sweeps drove it; no test pinned the values. They are the
// AISC F2 relations, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSteelBeamFlexure } from "../../calc-steel.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const base = { fy: 50, zx: 101, mu: 200 };

test("Mp = Fy*Zx (kip-in), Mn = Mp/12 (kip-ft), ASD Omega 1.67, LRFD phi 0.90", () => {
  const r = computeSteelBeamFlexure(base);
  assert.ok(near(r.mp_kipin, 50 * 101), "Mp = Fy Zx");
  assert.equal(r.mp_kipin, 5050, "5050 kip-in");
  assert.ok(near(r.mn_kipft, 5050 / 12), "Mn = Mp/12");
  assert.ok(Math.abs(r.mn_kipft - 420.833) < 1e-3, `~420.8 kip-ft, got ${r.mn_kipft}`);
  assert.ok(near(r.ma_kipft, r.mn_kipft / 1.67), "ASD Omega 1.67");
  assert.ok(Math.abs(r.ma_kipft - 252.0) < 0.01, `~252 kip-ft, got ${r.ma_kipft}`);
  assert.ok(near(r.phi_mn, 0.90 * r.mn_kipft), "LRFD phi 0.90");
  assert.ok(Math.abs(r.phi_mn - 378.75) < 0.01, `~378.75 kip-ft, got ${r.phi_mn}`);
});

test("Strength scales linearly with Zx and Fy", () => {
  const b = computeSteelBeamFlexure(base);
  assert.ok(near(computeSteelBeamFlexure({ ...base, zx: 202 }).mn_kipft, 2 * b.mn_kipft), "2x Zx -> 2x Mn");
  assert.ok(near(computeSteelBeamFlexure({ ...base, fy: 36 }).mn_kipft, b.mn_kipft * 36 / 50), "Mn scales with Fy");
});

test("Utilization is reported only when a demand is given", () => {
  assert.equal(computeSteelBeamFlexure({ ...base, mu: 0 }).util_asd, null, "no demand -> null");
  const r = computeSteelBeamFlexure(base);
  assert.ok(near(r.util_asd, 200 / r.ma_kipft), "util = Mu / Ma");
  assert.ok(Math.abs(r.util_asd - 0.7937) < 1e-4, `~0.794, got ${r.util_asd}`);
});

test("Invalid inputs are refused", () => {
  assert.ok(computeSteelBeamFlexure({ ...base, fy: 0 }).error, "Fy <= 0");
  assert.ok(computeSteelBeamFlexure({ ...base, zx: 0 }).error, "Zx <= 0");
  assert.ok(computeSteelBeamFlexure({ ...base, mu: -1 }).error, "negative demand");
});
