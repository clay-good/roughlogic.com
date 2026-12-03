// ASCE 7-22 velocity pressure exposure coefficient Kz: value-pin (calc-construction.js).
//
// computeWindKz returns Kz = 2.41*(z/zg)^(2/alpha) for 15 ft <= z <= zg, held at
// the z = 15 ft value below 15 ft, with the ASCE 7-22 Table 26.11-1 exposure
// constants (B 7.5/3280, C 9.8/2460, D 11.5/1935). Only the generic sweeps
// drove it. The 2.41 coefficient and the terrain constants are the ASCE 7-22
// values, authored here from the standard, not read from the calculator.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeWindKz } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

// ASCE 7-22 Table 26.11-1, authored from the standard.
const TERRAIN = { B: { alpha: 7.5, zg: 3280 }, C: { alpha: 9.8, zg: 2460 }, D: { alpha: 11.5, zg: 1935 } };
const kzFormula = (exp, z) => 2.41 * Math.pow(Math.max(z, 15) / TERRAIN[exp].zg, 2 / TERRAIN[exp].alpha);

test("Exposure C at 50 ft matches the ASCE 7-22 formula (~1.09)", () => {
  const r = computeWindKz({ exposure: "C", z_ft: 50 });
  assert.ok(near(r.kz, kzFormula("C", 50)), "matches the independent recompute");
  assert.ok(near(r.kz, 1.0882234, 1e-6), "Kz = 1.09");
  assert.equal(r.zg_ft, 2460, "Exposure C gradient height");
  assert.equal(r.alpha, 9.8, "Exposure C power-law exponent");
});

test("At the 30 ft stub height Kz is 0.69/0.98/1.17 for B/C/D", () => {
  assert.ok(near(computeWindKz({ exposure: "B", z_ft: 30 }).kz, 0.6892070, 1e-6), "B ~0.69");
  assert.ok(near(computeWindKz({ exposure: "C", z_ft: 30 }).kz, 0.9804891, 1e-6), "C ~0.98");
  assert.ok(near(computeWindKz({ exposure: "D", z_ft: 30 }).kz, 1.1676455, 1e-6), "D ~1.17");
});

test("Self-consistency: at z = zg the power-law base is 1, so Kz = 2.41", () => {
  for (const exp of ["B", "C", "D"]) {
    const r = computeWindKz({ exposure: exp, z_ft: TERRAIN[exp].zg });
    assert.ok(near(r.kz, 2.41), `${exp}: Kz = 2.41 at the gradient height`);
    assert.equal(r.above_zg, false, `${exp}: z = zg is not above zg`);
  }
});

test("Below 15 ft, Kz is held at the 15 ft floor value", () => {
  const low = computeWindKz({ exposure: "C", z_ft: 8 });
  const floor = computeWindKz({ exposure: "C", z_ft: 15 });
  assert.equal(low.floored, true, "flagged as floored");
  assert.equal(low.z_used_ft, 15, "height used is 15 ft");
  assert.ok(near(low.kz, floor.kz), "same Kz as at 15 ft");
  assert.ok(near(low.kz, kzFormula("C", 15)), "the 15 ft formula value");
});

test("Kz rises with height and above zg is flagged", () => {
  const lo = computeWindKz({ exposure: "C", z_ft: 30 }).kz;
  const hi = computeWindKz({ exposure: "C", z_ft: 200 }).kz;
  assert.ok(hi > lo, "a taller building sees a larger Kz");
  assert.equal(computeWindKz({ exposure: "C", z_ft: 3000 }).above_zg, true, "3000 ft > the 2460 ft zg");
});

test("A smoother exposure gives a larger Kz at the same height", () => {
  const b = computeWindKz({ exposure: "B", z_ft: 60 }).kz;
  const c = computeWindKz({ exposure: "C", z_ft: 60 }).kz;
  const d = computeWindKz({ exposure: "D", z_ft: 60 }).kz;
  assert.ok(d > c && c > b, "open water (D) > open terrain (C) > suburban (B)");
});

test("Bad exposure and non-positive height are refused", () => {
  assert.ok(computeWindKz({ exposure: "A", z_ft: 30 }).error, "Exposure A refused");
  assert.ok(computeWindKz({ exposure: "C", z_ft: 0 }).error, "zero height refused");
});
