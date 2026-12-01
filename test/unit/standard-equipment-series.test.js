// Standard equipment size series: NEMA motor HP and transformer kVA.
//
// A mutation screen (docs/table-mutation-screen.md) found most rungs of these
// standard-size ladders held by no test: NEMA_HP_SIZES (calc-hvac.js, 24/25)
// and TRANSFORMER_KVA_STEPS / _1PH (calc-electrical.js, 9/11 and 5/11). These
// pick the recommended motor or transformer size, so a wrong rung ships a wrong
// recommendation.
//
// This test drives every rung through the public compute function and compares
// to series authored here from the standards (NEMA MG-1 motor HP; ANSI/IEEE
// C57.12 transformer kVA), not copied from the code.
//
// Noted, not changed: the single-phase kVA series differs between its two homes
// -- standard-sizes.js transformer_kVA_1ph starts at 5 kVA (a standard C57
// rating) while calc-electrical.js TRANSFORMER_KVA_STEPS_1PH starts at 10, so
// computeTransformerSize and computeTransformerKvaSizing can recommend a
// different smallest single-phase size. Left as a pre-existing design floor.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeFanMotorBhp } from "../../calc-hvac.js";
import { computeTransformerKvaSizing } from "../../calc-electrical.js";

// NEMA MG-1 integral-HP series as carried by the tile (stops at 300 hp).
const NEMA_HP = [0.25, 0.33, 0.5, 0.75, 1, 1.5, 2, 3, 5, 7.5, 10, 15, 20, 25, 30, 40, 50, 60, 75, 100, 125, 150, 200, 250, 300];

// computeFanMotorBhp: motorHp = (CFM*TSP/6356)/eta_fan/eta_drive. With
// eta=1 and TSP=6.356, motorHp = CFM/1000.
const forHp = (targetHp) => ({ cfm: targetHp * 1000, tsp_inwc: 6.356, eta_fan: 1, eta_drive: 1 });

test("NEMA MG-1: computeFanMotorBhp pins every standard motor HP", () => {
  NEMA_HP.forEach((hp, i) => {
    const prev = i > 0 ? NEMA_HP[i - 1] : 0;
    const midBelow = prev + (hp - prev) / 2;
    assert.equal(computeFanMotorBhp(forHp(midBelow)).next_nema_hp, hp, `mid-gap below ${hp} hp`);
    if (i + 1 < NEMA_HP.length) {
      const next = NEMA_HP[i + 1];
      assert.equal(computeFanMotorBhp(forHp(hp + (next - hp) / 2)).next_nema_hp, next, `just above ${hp} hp -> ${next}`);
    }
  });
});

// ANSI/IEEE C57.12 standard transformer kVA, as carried by the tile.
const KVA_3PH = [15, 30, 45, 75, 112.5, 150, 225, 300, 500, 750, 1000];
const KVA_1PH = [10, 15, 25, 37.5, 50, 75, 100, 167, 250, 333, 500];

function checkKvaLadder(series, phase) {
  series.forEach((kva, i) => {
    const prev = i > 0 ? series[i - 1] : 0;
    const midBelow = prev + (kva - prev) / 2;
    const r = computeTransformerKvaSizing({ loads: [{ kVA: midBelow }], primary_V: 480, secondary_V: 208, phase, growth_reserve_pct: 0 });
    assert.equal(r.recommended_kVA, kva, `${phase} mid-gap below ${kva} kVA`);
    if (i + 1 < series.length) {
      const next = series[i + 1];
      const r2 = computeTransformerKvaSizing({ loads: [{ kVA: kva + (next - kva) / 2 }], primary_V: 480, secondary_V: 208, phase, growth_reserve_pct: 0 });
      assert.equal(r2.recommended_kVA, next, `${phase} just above ${kva} kVA -> ${next}`);
    }
  });
}

test("ANSI/IEEE C57.12: computeTransformerKvaSizing pins the three-phase kVA series", () => {
  checkKvaLadder(KVA_3PH, "three");
});

test("ANSI/IEEE C57.12: computeTransformerKvaSizing pins the single-phase kVA series", () => {
  checkKvaLadder(KVA_1PH, "single");
});
