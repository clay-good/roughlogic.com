// EGC for conductors in parallel raceways (NEC 250.122(F)): value-pin (calc-electricalanalysis.js).
//
// computeEgcParallelRaceways: each raceway gets its OWN full-size EGC sized to the WHOLE circuit's OCPD
//   (not the OCPD divided among the sets); the divided figure is shown for contrast. Only the generic
//   sweeps drove it. Values authored from NEC 250.122(F), not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeEgcParallelRaceways as compute } from "../../calc-electricalanalysis.js";
import { computeEGCSize } from "../../calc-electrical.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("400 A OCPD across 2 copper raceways", () => {
  const r = compute({ ocpd_A: 400, raceway_count: 2, material: "copper" });
  assert.equal(r.total_egc_count, 2, "one full EGC per raceway");
  assert.ok(near(r.divided_ocpd_A, 400 / 2), "the WRONG divided figure is 200 A");
  // The rule: each raceway's EGC is sized to the whole OCPD, not the divided value.
  assert.equal(r.egc_per_raceway_awg, computeEGCSize({ ocpd_A: 400, material: "copper" }).egc_awg, "full-OCPD size");
  assert.equal(r.undersized_awg, computeEGCSize({ ocpd_A: 200, material: "copper" }).egc_awg, "the mistake sizes from 200 A");
  assert.equal(r.same_either_way, false, "400 A -> 3 AWG, 200 A -> 6 AWG differ");
});

test("Guards: single raceway, bad material", () => {
  assert.ok(compute({ ocpd_A: 400, raceway_count: 1, material: "copper" }).error, "one raceway is the ordinary case");
  assert.ok(compute({ ocpd_A: 400, raceway_count: 2, material: "gold" }).error, "material copper or aluminum");
});
