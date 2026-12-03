// Carbon equivalent (weldability screen): value-pin (calc-shop.js).
//
// computeCarbonEquivalent is the AWS D1.1 Annex XI / IIW formula:
//   CE = C + (Mn + Si)/6 + (Cr + Mo + V)/5 + (Ni + Cu)/15
// (with Si = 0 this is the classic IIW carbon equivalent). Bands: < 0.35 readily weldable,
// 0.35-0.55 preheat advised, > 0.55 high hardenability. Only the generic sweeps drove it.
// The formula, the three divisors, and the band edges are authored here, not read from the
// code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCarbonEquivalent } from "../../calc-shop.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("0.25 C, 0.8 Mn -> 0.25 + 0.8/6 = 0.3833 (medium band)", () => {
  const r = computeCarbonEquivalent({ c: 0.25, mn: 0.8 });
  assert.ok(near(r.carbon_equivalent, 0.25 + 0.8 / 6), "C + Mn/6 with the other groups zero");
  assert.ok(near(r.carbon_equivalent, 0.3833333333333333));
  assert.equal(r.band, "medium", "0.35-0.55 -> preheat generally advised");
});

test("The three group divisors are 6, 5 and 15", () => {
  // Isolate each group: 6 Mn alone / 6, 5 Cr alone / 5, 15 Ni alone / 15 each contribute 1.0.
  const mn = computeCarbonEquivalent({ mn: 6 });
  const cr = computeCarbonEquivalent({ cr: 5 });
  const ni = computeCarbonEquivalent({ ni: 15 });
  assert.ok(near(mn.carbon_equivalent, 1.0), "Mn/6: 6% Mn contributes 1.0");
  assert.ok(near(cr.carbon_equivalent, 1.0), "Cr/5: 5% Cr contributes 1.0");
  assert.ok(near(ni.carbon_equivalent, 1.0), "Ni/15: 15% Ni contributes 1.0");
  // Si rides with Mn (the /6 group); Cu rides with Ni (the /15 group).
  assert.ok(near(computeCarbonEquivalent({ si: 6 }).carbon_equivalent, 1.0), "Si also /6");
  assert.ok(near(computeCarbonEquivalent({ cu: 15 }).carbon_equivalent, 1.0), "Cu also /15");
});

test("Band edges: low < 0.35 <= medium <= 0.55 < high", () => {
  assert.equal(computeCarbonEquivalent({ c: 0.30 }).band, "low", "0.30 is readily weldable");
  assert.equal(computeCarbonEquivalent({ c: 0.35 }).band, "medium", "exactly 0.35 is medium");
  assert.equal(computeCarbonEquivalent({ c: 0.55 }).band, "medium", "exactly 0.55 is still medium");
  const high = computeCarbonEquivalent({ c: 0.20, mn: 1.2, si: 0.3, cr: 0.5, mo: 0.2, v: 0.1, ni: 0.3, cu: 0.15 });
  assert.ok(near(high.carbon_equivalent, 0.64), "full composition -> 0.64");
  assert.equal(high.band, "high", "> 0.55 is high hardenability");
});

test("Guards: a negative element percent is refused; all-zero is the empty band", () => {
  assert.ok(computeCarbonEquivalent({ c: -0.1 }).error, "negative C refused");
  assert.equal(computeCarbonEquivalent({}).band, "none", "no composition -> none");
});
