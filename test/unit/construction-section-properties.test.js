// Cross-section properties (rectangle / round / pipe / tube): value-pin
// (calc-construction.js).
//
// computeSectionProperties returns the first-principles section properties:
// rectangle I = b*h^3/12, round I = pi*d^4/64, pipe I = pi*(d^4-di^4)/64, tube
// I = (b*h^3 - bi*hi^3)/12 (bi, hi = outer minus twice the wall), with S = I/c,
// c the extreme-fiber distance, and r = sqrt(I/A). Only the generic bounds sweeps
// drove it; no test pinned the values. These formulas are standard mechanics, not
// read from the calculator.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSectionProperties } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Rectangle: A=b*h, I=b*h^3/12, S=b*h^2/6, c=h/2, r=h/sqrt(12)", () => {
  // 1.5 x 7.25 (a dressed 2x8).
  const b = 1.5, h = 7.25;
  const r = computeSectionProperties({ shape: "rectangle", b_in: b, h_in: h });
  assert.ok(near(r.A_in2, b * h), "A = 10.875 in^2");
  assert.ok(near(r.I_in4, b * Math.pow(h, 3) / 12), "I = b*h^3/12 = 47.635 in^4");
  assert.ok(near(r.c_in, h / 2), "c = h/2 = 3.625 in");
  assert.ok(near(r.S_in3, b * h * h / 6), "S = b*h^2/6 = 13.141 in^3");
  assert.ok(near(r.r_in, h / Math.sqrt(12)), "r = h/sqrt(12) = 2.093 in");
});

test("S = I/c and r = sqrt(I/A) hold as identities", () => {
  const r = computeSectionProperties({ shape: "rectangle", b_in: 2, h_in: 10 });
  assert.ok(near(r.S_in3, r.I_in4 / r.c_in), "S = I/c");
  assert.ok(near(r.r_in, Math.sqrt(r.I_in4 / r.A_in2)), "r = sqrt(I/A)");
});

test("Solid round: A=pi*d^2/4, I=pi*d^4/64, S=pi*d^3/32, r=d/4", () => {
  const d = 4;
  const r = computeSectionProperties({ shape: "round", d_in: d });
  assert.ok(near(r.A_in2, Math.PI * d * d / 4), "A = pi*d^2/4");
  assert.ok(near(r.I_in4, Math.PI * Math.pow(d, 4) / 64), "I = pi*d^4/64");
  assert.ok(near(r.S_in3, Math.PI * Math.pow(d, 3) / 32), "S = pi*d^3/32");
  assert.ok(near(r.r_in, d / 4), "r = d/4 for a solid round");
});

test("Pipe: I = pi*(d^4 - di^4)/64; a pipe approaches the solid round as di -> 0", () => {
  const d = 4, di = 3;
  const r = computeSectionProperties({ shape: "pipe", d_in: d, di_in: di });
  assert.ok(near(r.A_in2, Math.PI * (d * d - di * di) / 4), "A = pi*(d^2-di^2)/4");
  assert.ok(near(r.I_in4, Math.PI * (Math.pow(d, 4) - Math.pow(di, 4)) / 64), "I = pi*(d^4-di^4)/64");
  // A very thin bore approaches the solid-round I.
  const solid = computeSectionProperties({ shape: "round", d_in: d });
  const thin = computeSectionProperties({ shape: "pipe", d_in: d, di_in: 0.001 });
  assert.ok(Math.abs(thin.I_in4 - solid.I_in4) < 1e-6, "pipe with a pinhole bore ~ solid round");
});

test("Rectangular tube: I = (b*h^3 - bi*hi^3)/12 with bi,hi = outer minus 2t", () => {
  const b = 4, h = 6, t = 0.5;
  const bi = b - 2 * t, hi = h - 2 * t; // 3 x 5
  const r = computeSectionProperties({ shape: "tube", b_in: b, h_in: h, di_in: t });
  assert.ok(near(r.A_in2, b * h - bi * hi), "A = outer - inner = 9 in^2");
  assert.ok(near(r.I_in4, (b * Math.pow(h, 3) - bi * Math.pow(hi, 3)) / 12), "I = (b*h^3 - bi*hi^3)/12 = 40.75 in^4");
  assert.ok(near(r.c_in, h / 2), "c = h/2 = 3 in");
});

test("I scales with the cube of the bending depth", () => {
  const shallow = computeSectionProperties({ shape: "rectangle", b_in: 2, h_in: 4 });
  const deep = computeSectionProperties({ shape: "rectangle", b_in: 2, h_in: 8 });
  assert.ok(near(deep.I_in4 / shallow.I_in4, 8), "doubling h raises I by 2^3 = 8");
});

test("Bad shape and invalid dimensions are refused", () => {
  assert.ok(computeSectionProperties({ shape: "triangle", b_in: 2, h_in: 4 }).error, "bad shape refused");
  assert.ok(computeSectionProperties({ shape: "rectangle", b_in: 0, h_in: 4 }).error, "zero width refused");
  assert.ok(computeSectionProperties({ shape: "pipe", d_in: 4, di_in: 4 }).error, "inner >= outer refused");
  assert.ok(computeSectionProperties({ shape: "tube", b_in: 4, h_in: 6, di_in: 3 }).error, "wall too thick refused");
});
