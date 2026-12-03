// ASCE 7 §26.11.4 rigid-building gust-effect factor G: value-pin (calc-construction.js).
//
// computeWindGustEffectFactor computes G = 0.925*(1 + 1.7*gQ*Iz*Q)/(1 + 1.7*gv*Iz)
// with gQ=gv=3.4, Iz = c*(33/zbar)^(1/6), Lz = l*(zbar/33)^eps,
// Q = sqrt(1/(1 + 0.63*((B+h)/Lz)^0.63)), zbar = max(0.6h, zmin), and the
// Table 26.11-1 terrain constants. Only the generic sweeps drove it. The
// 0.925 / 1.7 / 3.4 / 0.63 coefficients and the terrain constants are the
// ASCE 7 values, authored here from the standard, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeWindGustEffectFactor } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

// ASCE 7 Table 26.11-1, authored from the standard.
const TERR = {
  B: { c: 0.30, l: 320, eps: 1 / 3, zmin: 30 },
  C: { c: 0.20, l: 500, eps: 1 / 5, zmin: 15 },
  D: { c: 0.15, l: 650, eps: 1 / 8, zmin: 7 },
};
function gust(exp, h, B) {
  const k = TERR[exp];
  const zbar = Math.max(0.6 * h, k.zmin);
  const iz = k.c * Math.pow(33 / zbar, 1 / 6);
  const lz = k.l * Math.pow(zbar / 33, k.eps);
  const q = Math.sqrt(1 / (1 + 0.63 * Math.pow((B + h) / lz, 0.63)));
  const g = (0.925 * (1 + 1.7 * 3.4 * iz * q)) / (1 + 1.7 * 3.4 * iz);
  return { zbar, iz, lz, q, g };
}

test("Exposure C, 30 ft tall, 100 ft wide matches the ASCE 7 recompute (~0.86)", () => {
  const r = computeWindGustEffectFactor({ exposure: "C", h_ft: 30, b_ft: 100 });
  const x = gust("C", 30, 100);
  assert.ok(near(r.zbar_ft, x.zbar), "zbar = max(0.6h, zmin) = 18 ft");
  assert.ok(near(r.zbar_ft, 18), "zbar = 18 ft");
  assert.ok(near(r.iz, x.iz), "Iz");
  assert.ok(near(r.lz_ft, x.lz), "Lz");
  assert.ok(near(r.q, x.q), "Q");
  assert.ok(near(r.g_factor, x.g), "G matches the recompute");
  assert.ok(near(r.g_factor, 0.8627592, 1e-6), "G = 0.86, so the 0.85 default is slightly unconservative");
});

test("zbar is clamped up to zmin (Exposure B, zmin = 30 ft)", () => {
  // 0.6*30 = 18 ft < the 30 ft zmin for Exposure B, so zbar floors at 30.
  const r = computeWindGustEffectFactor({ exposure: "B", h_ft: 30, b_ft: 100 });
  assert.equal(r.zbar_clamped, true, "flagged clamped");
  assert.ok(near(r.zbar_ft, 30), "zbar held at zmin = 30 ft");
  assert.ok(near(r.g_factor, gust("B", 30, 100).g), "G with the clamped zbar");
});

test("A tall building is not clamped (0.6h exceeds zmin)", () => {
  const r = computeWindGustEffectFactor({ exposure: "C", h_ft: 60, b_ft: 100 });
  assert.equal(r.zbar_clamped, false, "0.6*60 = 36 ft > the 15 ft zmin");
  assert.ok(near(r.zbar_ft, 36), "zbar = 0.6h = 36 ft");
});

test("Exposure C has a 15 ft zmin: a short building clamps to it", () => {
  // 0.6*20 = 12 ft < the 15 ft C zmin, so zbar floors at 15.
  const r = computeWindGustEffectFactor({ exposure: "C", h_ft: 20, b_ft: 100 });
  assert.equal(r.zbar_clamped, true, "flagged clamped");
  assert.ok(near(r.zbar_ft, 15), "zbar held at the 15 ft C zmin");
});

test("Full independent recompute across exposures", () => {
  for (const [exp, h, B] of [["B", 45, 80], ["C", 50, 120], ["D", 35, 60]]) {
    const r = computeWindGustEffectFactor({ exposure: exp, h_ft: h, b_ft: B });
    assert.ok(near(r.g_factor, gust(exp, h, B).g), `${exp} ${h}x${B}`);
  }
});

test("G is in the physical neighborhood of 0.85 and reasonable", () => {
  const r = computeWindGustEffectFactor({ exposure: "C", h_ft: 30, b_ft: 100 });
  assert.ok(r.g_factor > 0.8 && r.g_factor < 0.95, "a rigid low-rise G sits near 0.85-0.90");
});

test("Bad exposure and non-positive dimensions are refused", () => {
  assert.ok(computeWindGustEffectFactor({ exposure: "A", h_ft: 30, b_ft: 100 }).error, "Exposure A refused");
  assert.ok(computeWindGustEffectFactor({ exposure: "C", h_ft: 0, b_ft: 100 }).error, "zero height refused");
  assert.ok(computeWindGustEffectFactor({ exposure: "C", h_ft: 30, b_ft: 0 }).error, "zero width refused");
});
