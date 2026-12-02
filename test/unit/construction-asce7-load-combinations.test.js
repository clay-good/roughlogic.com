// ASCE 7-22 §2.4.1 basic ASD load combinations: value-pin (calc-construction.js).
//
// computeAsce7LoadCombinations returns the seven basic ASD combinations that size
// a member and reveal net uplift. Only the generic bounds sweeps drove it; no test
// pinned the combination factors. A wrong factor understates a demand (undersized
// member) or overstates the counteracting dead load in an uplift case (a
// connection that lets go), so each factor is pinned here, authored from ASCE
// 7-22 §2.4.1, not read from the code.
//
//   1) D   2) D+L   3) D+(Lr or 0.7S or R)   4) D+0.75L+0.75(Lr or 0.7S or R)
//   5) D+0.6W   6) D+0.75L+0.75(0.6W)+0.75(Lr or 0.7S or R)   7) 0.6D+0.6W
// The 0.7 snow factor applies to strength-level ASCE 7-22 snow only; 7-16 snow and
// Lr/R take 1.0.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeAsce7LoadCombinations } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

// Distinct magnitudes so each combination is identifiable in the returned array.
const D = 10, L = 100, S = 50, W = -40;

test("ASCE 7-22 §2.4.1: the seven ASD combinations match the standard (7-22 snow, 0.7S)", () => {
  const r = computeAsce7LoadCombinations({ dead_psf: D, live_psf: L, snow_psf: S, wind_psf: W, roof_load: "snow-7-22" });
  const roof = 0.7 * S; // strength-level snow reduced to service level
  const expected = [
    D,                                         // 1) D
    D + L,                                     // 2) D + L
    D + roof,                                  // 3) D + (0.7S)
    D + 0.75 * L + 0.75 * roof,                // 4) D + 0.75L + 0.75(0.7S)
    D + 0.6 * W,                               // 5) D + 0.6W
    D + 0.75 * L + 0.75 * 0.6 * W + 0.75 * roof, // 6) D + 0.75L + 0.75(0.6W) + 0.75(0.7S)
    0.6 * D + 0.6 * W,                         // 7) 0.6D + 0.6W
  ];
  assert.equal(r.combos.length, 7, "seven combinations");
  expected.forEach((e, i) => assert.ok(near(r.combos[i], e), `combo ${i + 1}: ${r.combos[i]} vs ${e}`));
});

test("ASCE 7 snow factor: 0.7 for 7-22 (strength) snow, 1.0 for 7-16 snow and Lr/R", () => {
  assert.equal(computeAsce7LoadCombinations({ dead_psf: D, snow_psf: S, roof_load: "snow-7-22" }).roof_factor, 0.7);
  assert.equal(computeAsce7LoadCombinations({ dead_psf: D, snow_psf: S, roof_load: "snow-7-16" }).roof_factor, 1.0);
  assert.equal(computeAsce7LoadCombinations({ dead_psf: D, snow_psf: S, roof_load: "lr-or-r" }).roof_factor, 1.0);
  // Combination 3 uses the full snow at 1.0 under 7-16, vs 0.7 under 7-22.
  const c22 = computeAsce7LoadCombinations({ dead_psf: D, snow_psf: S, roof_load: "snow-7-22" }).combos[2];
  const c16 = computeAsce7LoadCombinations({ dead_psf: D, snow_psf: S, roof_load: "snow-7-16" }).combos[2];
  assert.ok(near(c22, D + 0.7 * S) && near(c16, D + S), "7-16 snow is 30% heavier in combo 3");
});

test("The governing gravity demand is the max combination and sizes the member", () => {
  const r = computeAsce7LoadCombinations({ dead_psf: D, live_psf: L, snow_psf: S, wind_psf: W });
  assert.equal(r.governing_gravity_psf, Math.max(...r.combos), "governing = max");
  assert.equal(r.controlling_case_psf, Math.min(...r.combos), "controlling = min");
});

test("A controlling case below zero is reported as net uplift to resist", () => {
  // Light dead, strong wind uplift: 0.6D + 0.6W goes negative.
  const r = computeAsce7LoadCombinations({ dead_psf: 8, wind_psf: -50 });
  assert.ok(r.controlling_case_psf < 0, "an uplift case is negative");
  assert.ok(near(r.net_uplift_psf, -r.controlling_case_psf), "net uplift = -min");
  // Heavy dead, no wind: nothing goes negative, so no uplift.
  assert.equal(computeAsce7LoadCombinations({ dead_psf: 50, live_psf: 40 }).net_uplift_psf, 0, "no uplift when all combos positive");
});

test("Negative loads and an unknown roof-load type are refused", () => {
  assert.ok(computeAsce7LoadCombinations({ dead_psf: -1, snow_psf: 10 }).error, "negative D");
  assert.ok(computeAsce7LoadCombinations({ dead_psf: 10, live_psf: -1 }).error, "negative L");
  assert.ok(computeAsce7LoadCombinations({ dead_psf: 10, snow_psf: -1 }).error, "negative S");
  assert.ok(computeAsce7LoadCombinations({ dead_psf: 10, snow_psf: 10, roof_load: "seismic" }).error, "unknown roof load");
});
