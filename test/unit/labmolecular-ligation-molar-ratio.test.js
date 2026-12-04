// Ligation insert:vector molar ratio: value-pin (calc-labmolecular.js).
//
// computeLigationMolarRatio: standard molecular cloning. insert_ng = ratio x (insert_len / vector_len) x
//   vector_ng; vector_pmol = vector_ng / (vector_len x 650) x 1e3 (650 g/mol per dsDNA base pair);
//   insert_pmol = ratio x vector_pmol. Expected values authored from those relations, not read from the
//   code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeLigationMolarRatio as compute } from "../../calc-labmolecular.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("50 ng of 5000 bp vector, 1000 bp insert, 3:1 molar ratio", () => {
  const r = compute({ vector_ng: 50, vector_length_bp: 5000, insert_length_bp: 1000, molar_ratio: 3 });
  assert.ok(near(r.insert_ng, 3 * (1000 / 5000) * 50), "ratio x (len/len) x mass = 30 ng");
  assert.ok(near(r.vector_pmol, 50 / (5000 * 650) * 1e3), "mass / (len x 650 g/mol) ~ 0.01538 pmol");
  assert.ok(near(r.insert_pmol, 3 * (50 / (5000 * 650) * 1e3)), "3 x vector pmol ~ 0.04615 pmol");
});

test("the molar ratio is not a mass ratio: a short insert takes less mass", () => {
  const r = compute({ vector_ng: 50, vector_length_bp: 5000, insert_length_bp: 500, molar_ratio: 1 });
  assert.ok(near(r.insert_ng, 1 * (500 / 5000) * 50), "a tenth the length at 1:1 is a tenth the mass = 5 ng");
});
