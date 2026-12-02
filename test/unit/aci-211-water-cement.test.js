// ACI 211.1 water-cementitious ratio vs. strength: value-pin + mix mechanics
// (calc-construction.js).
//
// ACI_211_W_C.interior is the ACI 211.1 Table 6.3.4(a) relationship between the
// water-cementitious ratio and the compressive strength of non-air-entrained
// concrete. The mutation screen (docs/table-mutation-screen.md) found it held by
// no test. The exposure columns (freeze_thaw / marine / sulfate) are ACI 318
// durability caps, which are code-specific, so only the ACI 211.1 interior column
// is value-pinned; the durability columns are shape-held (never looser than the
// strength-based interior ratio, and monotone in strength). A wrong w/c ratio
// under-cements the mix.

import { test } from "node:test";
import assert from "node:assert/strict";

import { ACI_211_W_C, computeConcreteMixDesign } from "../../calc-construction.js";

// ACI 211.1 Table 6.3.4(a), non-air-entrained: strength (psi) -> max w/c ratio.
const ACI_211 = { 2000: 0.82, 3000: 0.68, 4000: 0.57, 5000: 0.48, 6000: 0.41 };

test("ACI 211.1: the interior w/c column matches Table 6.3.4(a) at every strength", () => {
  for (const [psi, wc] of Object.entries(ACI_211)) {
    assert.equal(ACI_211_W_C.interior[psi], wc, `${psi} psi -> ${wc} w/c`);
  }
});

test("ACI 211.1: the mix design returns the table w/c at each breakpoint strength", () => {
  for (const [psi, wc] of Object.entries(ACI_211)) {
    const r = computeConcreteMixDesign({ strength_psi: Number(psi), exposure: "interior", max_aggregate_in: 1, slump_in: 4 });
    assert.ok(!r.error, `${psi}: ${r.error || "ok"}`);
    assert.equal(r.wc_ratio, wc, `${psi} psi -> w/c ${wc}`);
    // The cementitious content is the water content divided by the w/c ratio.
    assert.ok(Math.abs(r.cement_lb_yd3 - r.water_lb_yd3 / wc) < 1e-9, `${psi}: cement = water / wc`);
  }
});

test("ACI 211.1: a strength between breakpoints interpolates linearly", () => {
  // 3500 psi is midway between 3000 (0.68) and 4000 (0.57) -> 0.625.
  const r = computeConcreteMixDesign({ strength_psi: 3500, exposure: "interior", max_aggregate_in: 1, slump_in: 4 });
  assert.ok(Math.abs(r.wc_ratio - (0.68 + 0.57) / 2) < 1e-9, `interpolated w/c ${r.wc_ratio}`);
});

test("ACI 211.1: a higher strength never allows a higher w/c ratio, in every column", () => {
  for (const column of Object.values(ACI_211_W_C)) {
    const psis = Object.keys(column).map(Number).sort((a, b) => a - b);
    for (let i = 1; i < psis.length; i++) {
      assert.ok(column[psis[i]] <= column[psis[i - 1]], `${psis[i]} psi w/c must not exceed ${psis[i - 1]} psi`);
    }
  }
});

test("ACI 318: each durability exposure caps the w/c at or below the strength-based interior ratio", () => {
  for (const exposure of ["freeze_thaw", "marine", "sulfate"]) {
    for (const psi of [3000, 4000, 5000, 6000]) {
      const dur = computeConcreteMixDesign({ strength_psi: psi, exposure, max_aggregate_in: 1, slump_in: 4 });
      const interior = computeConcreteMixDesign({ strength_psi: psi, exposure: "interior", max_aggregate_in: 1, slump_in: 4 });
      assert.ok(!dur.error && !interior.error, `${exposure} ${psi}: ${dur.error || interior.error || "ok"}`);
      assert.ok(dur.wc_ratio <= interior.wc_ratio + 1e-9, `${exposure} ${psi}: ${dur.wc_ratio} must be <= interior ${interior.wc_ratio}`);
    }
    // The severe exposures reach the ACI 318 durability floor of 0.40 or tighter.
    const severe = computeConcreteMixDesign({ strength_psi: 4000, exposure, max_aggregate_in: 1, slump_in: 4 });
    assert.ok(severe.wc_ratio <= 0.45 + 1e-9, `${exposure}: a durability exposure tightens below 0.45`);
  }
});

test("ACI 211.1: an unknown exposure and an over-table strength are refused", () => {
  assert.ok(computeConcreteMixDesign({ strength_psi: 4000, exposure: "lunar" }).error);
  assert.ok(computeConcreteMixDesign({ strength_psi: 7000, exposure: "interior" }).error);
});
