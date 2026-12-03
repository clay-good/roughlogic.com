// NDS nail single-shear lateral yield: value-pin (calc-construction.js).
//
// computeWoodNailLateral returns the NDS Table 12.3.1B single-shear nail value Z
// (minimum of the six yield modes) with the dowel bearing Fe = 16,600*G^1.84,
// the Table I1 bending yield Fyb by diameter, the nail reduction term
// Rd = 2.2 (D<=0.17) else 10D+0.5, and for a toenail the length/3 side member,
// the cos(30) penetration geometry, and Ctn = 0.83. Only the generic sweeps
// drove it. These sub-constants are the NDS values, authored from the standard.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeWoodNailLateral } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Toenail example: the sub-constants and geometry match the NDS model", () => {
  const r = computeWoodNailLateral({ d_in: 0.162, length_in: 3.5, side_in: 1.5, gm: 0.5, gs: 0.5, toenail: "yes", cd: 1.0 });
  assert.ok(near(r.fem_psi, 16600 * Math.pow(0.5, 1.84)), "Fe = 16,600*G^1.84");
  assert.ok(near(r.fem_psi, 4636.7416229997125, 1e-6), "Fe = 4637 psi at G 0.50");
  assert.equal(r.fyb_psi, 90000, "Fyb = 90,000 psi for a 0.162 in nail (NDS Table I1)");
  assert.ok(near(r.rd, 2.2), "Rd = 2.2 for D <= 0.17 in");
  assert.ok(near(r.side_len_in, 3.5 / 3), "toenail side member = length/3");
  assert.ok(near(r.p_in, 3.5 * Math.cos(Math.PI / 6) - 3.5 / 3), "penetration = L*cos(30) - L/3");
  assert.ok(near(r.p_in, 1.864422246578869, 1e-6), "p = 1.86 in");
  assert.equal(r.ctn, 0.83, "toenail factor Ctn = 0.83");
  assert.ok(near(r.z_adj_lb, r.z_lb * 0.83 * 1.0), "adjusted Z = Z * Ctn * CD");
});

test("Bending yield Fyb steps down with diameter (NDS Table I1)", () => {
  const fyb = (d) => computeWoodNailLateral({ d_in: d, length_in: 4, side_in: 0.5, gm: 0.5, gs: 0.5, toenail: "no" }).fyb_psi;
  assert.equal(fyb(0.131), 100000, "<= 0.142 in -> 100,000 psi");
  assert.equal(fyb(0.162), 90000, "<= 0.177 in -> 90,000 psi");
  assert.equal(fyb(0.207), 80000, "<= 0.236 in -> 80,000 psi");
  assert.equal(fyb(0.244), 70000, "> 0.236 in -> 70,000 psi");
});

test("Rd is 2.2 below 0.17 in and 10D+0.5 above", () => {
  const thin = computeWoodNailLateral({ d_in: 0.162, length_in: 4, side_in: 0.5, gm: 0.5, gs: 0.5, toenail: "no" });
  const thick = computeWoodNailLateral({ d_in: 0.2, length_in: 4, side_in: 0.5, gm: 0.5, gs: 0.5, toenail: "no" });
  assert.ok(near(thin.rd, 2.2), "D 0.162 -> Rd 2.2");
  assert.ok(near(thick.rd, 10 * 0.2 + 0.5), "D 0.2 -> Rd 2.5");
});

test("A face (not toe) nail: side member is the input and p = length - side", () => {
  const r = computeWoodNailLateral({ d_in: 0.148, length_in: 3, side_in: 0.5, gm: 0.5, gs: 0.5, toenail: "no", cd: 1.0 });
  assert.ok(near(r.side_len_in, 0.5), "side member = input thickness");
  assert.ok(near(r.p_in, 3 - 0.5), "penetration = length - side = 2.5 in");
  assert.equal(r.ctn, 1.0, "no toenail reduction for a face nail");
  assert.ok(near(r.z_adj_lb, r.z_lb), "adjusted = Z at CD 1.0, Ctn 1.0");
});

test("Z is the minimum of the six yield modes", () => {
  const r = computeWoodNailLateral({ d_in: 0.148, length_in: 3, side_in: 0.5, gm: 0.5, gs: 0.5, toenail: "no", cd: 1.0 });
  assert.equal(r.governing_mode, "IIIs", "mode IIIs governs this 10d case");
  assert.ok(near(r.z_lb, 89.44642821724845, 1e-6), "Z = 89.4 lb");
});

test("A nail too short to reach 6D penetration, and bad inputs, are refused", () => {
  // 2 in nail, 1.5 in side -> 0.5 in into the main, well under 6*0.162 = 0.97 in.
  assert.ok(computeWoodNailLateral({ d_in: 0.162, length_in: 2, side_in: 1.5, gm: 0.5, gs: 0.5, toenail: "no" }).error, "insufficient penetration refused");
  assert.ok(computeWoodNailLateral({ d_in: 0.25, length_in: 3, side_in: 0.5 }).error, "0.25 in is the bolt calc, not a nail");
  assert.ok(computeWoodNailLateral({ d_in: 0.148, length_in: 0, side_in: 0.5 }).error, "zero length refused");
});
