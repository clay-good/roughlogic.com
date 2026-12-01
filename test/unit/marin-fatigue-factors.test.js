// Marin endurance-limit factors: value hold (calc-machining.js).
//
// MARIN_RELIABILITY (reliability factor k_e) and MARIN_KC (load factor k_c) are
// two of the Marin modifying factors in Shigley's corrected endurance limit
// Se = ka kb kc kd ke Se'. The mutation screen (docs/table-mutation-screen.md)
// found 3 of 5 (reliability) and 1 of 3 (load) values held by no test. A wrong
// factor over- or under-states the fatigue endurance limit.
//
// The expected values are authored from Shigley's Mechanical Engineering Design,
// not copied from the code: the reliability factors are Table 6-5 and also follow
// k_e = 1 - 0.08 z_a (z_a the standard-normal variate for the reliability); the
// load factors are 1.0 bending, 0.85 axial, 0.59 torsion. Both tables are
// internal, so each is driven through computeEnduranceLimitMarin, which returns
// ke and kc.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeEnduranceLimitMarin } from "../../calc-machining.js";

const BASE = { ultimate_strength_psi: 105000, surface_finish: "machined", diameter_in: 1, temperature_factor_kd: 1 };

// Shigley Table 6-5: reliability % -> [k_e, standard-normal variate z_a].
const RELIABILITY = {
  50: [1.0, 0],
  90: [0.897, 1.288],
  95: [0.868, 1.645],
  99: [0.814, 2.326],
  "99.9": [0.753, 3.091],
};

const keFor = (reliability_pct) =>
  computeEnduranceLimitMarin({ ...BASE, reliability_pct, load_type: "bending" }).ke;
const kcFor = (load_type) =>
  computeEnduranceLimitMarin({ ...BASE, load_type, reliability_pct: "99" }).kc;

test("Marin k_e: reliability factors match Shigley Table 6-5 and the 1 - 0.08 z_a formula", () => {
  for (const [pct, [ke, z]] of Object.entries(RELIABILITY)) {
    assert.equal(keFor(pct), ke, `${pct}% reliability`);
    assert.ok(Math.abs(ke - (1 - 0.08 * z)) <= 5e-4, `${pct}%: ${ke} off the 1 - 0.08 z_a formula`);
  }
});

test("Marin k_e: the factor falls as the required reliability rises", () => {
  const order = ["50", "90", "95", "99", "99.9"];
  let prev = Infinity;
  for (const pct of order) {
    const ke = keFor(pct);
    assert.ok(ke > 0 && ke <= 1, `${pct}%: k_e ${ke} outside (0, 1]`);
    assert.ok(ke < prev || (pct === "50" && ke === 1), `${pct}%: k_e ${ke} did not fall below the lower reliability (${prev})`);
    prev = ke;
  }
});

test("Marin k_c: load factors are 1.0 bending, 0.85 axial, 0.59 torsion", () => {
  assert.equal(kcFor("bending"), 1.0);
  assert.equal(kcFor("axial"), 0.85);
  assert.equal(kcFor("torsion"), 0.59);
  // Bending is the rotating-beam basis (1.0); axial and torsion knock it down.
  assert.ok(kcFor("bending") > kcFor("axial"), "bending > axial");
  assert.ok(kcFor("axial") > kcFor("torsion"), "axial > torsion");
});
