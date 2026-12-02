// Livestock temperature-humidity index (THI): formula value-pin + threshold
// structure (calc-agriculture.js).
//
// computeTHI applies the published livestock THI equation and classifies the
// result against THI_THRESHOLDS (heat-stress bands by animal). The mutation
// screen (docs/table-mutation-screen.md) found both held by no test. The THI
// equation and the canonical dairy-cattle onset are value-pinned to the
// USDA-ARS / K-State livestock heat-stress standard; the cross-species threshold
// values vary by source and animal, so those are shape-held (strictly increasing
// bands, monotone classification) rather than value-pinned. A wrong THI or onset
// mis-flags an animal heat-stress emergency.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeTHI, THI_THRESHOLDS } from "../../calc-agriculture.js";

// THI = T_F - (0.55 - 0.0055*RH) * (T_F - 58). Authored from the standard.
const thi = (T_F, RH) => T_F - (0.55 - 0.0055 * RH) * (T_F - 58);

test("THI: the equation matches the published livestock formula at several points", () => {
  for (const [T, RH] of [[90, 60], [80, 50], [75, 0], [100, 100], [58, 40]]) {
    const r = computeTHI({ temperature: T, unit: "F", rh_percent: RH, animal: "dairy-cow" });
    assert.ok(!r.error, r.error);
    assert.ok(Math.abs(r.THI - thi(T, RH)) < 1e-9, `${T}F/${RH}% -> THI ${r.THI} vs ${thi(T, RH)}`);
  }
  // The documented anchor: 90 F, 60% RH -> 82.96.
  assert.ok(Math.abs(computeTHI({ temperature: 90, unit: "F", rh_percent: 60, animal: "dairy-cow" }).THI - 82.96) < 1e-9);
  // At 100% RH the humidity term vanishes (0.55 - 0.55 = 0), so THI == T_F.
  const sat = computeTHI({ temperature: 85, unit: "F", rh_percent: 100, animal: "dairy-cow" });
  assert.ok(Math.abs(sat.THI - 85) < 1e-9, "at 100% RH, THI equals the dry-bulb temperature");
});

test("THI: Celsius input converts before the index (same THI as the F equivalent)", () => {
  // 32 C = 89.6 F.
  const c = computeTHI({ temperature: 32, unit: "C", rh_percent: 50, animal: "dairy-cow" });
  const f = computeTHI({ temperature: 89.6, unit: "F", rh_percent: 50, animal: "dairy-cow" });
  assert.ok(Math.abs(c.THI - f.THI) < 1e-9, "C and the F-equivalent give the same THI");
});

test("THI: the dairy-cattle heat-stress onset is THI 72", () => {
  // THI >= 72 is the canonical dairy heat-stress onset.
  assert.equal(THI_THRESHOLDS["dairy-cow"].mild, 72);
  const r = computeTHI({ temperature: 90, unit: "F", rh_percent: 60, animal: "dairy-cow" });
  assert.equal(r.species_thresholds.mild, 72, "returned dairy onset threshold");
});

test("THI: each animal's bands strictly increase mild < moderate < severe < emergency", () => {
  for (const [animal, t] of Object.entries(THI_THRESHOLDS)) {
    assert.ok(t.mild < t.moderate, `${animal}: mild < moderate`);
    assert.ok(t.moderate < t.severe, `${animal}: moderate < severe`);
    assert.ok(t.severe < t.emergency, `${animal}: severe < emergency`);
  }
});

test("THI: the band only worsens as the index rises past each threshold", () => {
  const order = ["none", "mild", "moderate", "severe", "emergency"];
  // Hold RH at 100% so THI == T_F, then sweep temperature upward.
  let prev = -1;
  for (let T = 60; T <= 110; T += 1) {
    const r = computeTHI({ temperature: T, unit: "F", rh_percent: 100, animal: "dairy-cow" });
    const rank = order.indexOf(r.band);
    assert.ok(rank >= prev, `${T}F: band ${r.band} must not improve as THI rises`);
    prev = rank;
  }
  // The dairy thresholds place the transitions exactly: THI 71 none, 72 mild,
  // 79 moderate (THI < moderate is still mild, so 79 itself is moderate).
  assert.equal(computeTHI({ temperature: 71, unit: "F", rh_percent: 100, animal: "dairy-cow" }).band, "none");
  assert.equal(computeTHI({ temperature: 72, unit: "F", rh_percent: 100, animal: "dairy-cow" }).band, "mild");
  assert.equal(computeTHI({ temperature: 79, unit: "F", rh_percent: 100, animal: "dairy-cow" }).band, "moderate");
});

test("THI: an unknown animal, out-of-range humidity and bad unit are refused", () => {
  assert.ok(computeTHI({ temperature: 80, rh_percent: 50, animal: "camel" }).error);
  assert.ok(computeTHI({ temperature: 80, rh_percent: 150, animal: "dairy-cow" }).error);
  assert.ok(computeTHI({ temperature: 80, rh_percent: 50, unit: "K", animal: "dairy-cow" }).error);
});
