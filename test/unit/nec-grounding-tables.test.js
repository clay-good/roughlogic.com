// NEC grounding-conductor tables: full-row completeness.
//
// Two safety-critical tables in calc-electrical.js size grounding conductors,
// and a mutation screen (docs/table-mutation-screen.md) found most of their
// numbers held by no test (EGC 8/11 survivors, GEC 12/12 -- none held). An
// undersized equipment grounding conductor or grounding electrode conductor is
// a shock/fault-clearing hazard. This test drives every row through the public
// compute function and compares to values authored here from the NEC, not
// copied from the code (a test that echoed the code verifies nothing).
//
// NEC Table 250.122 (minimum EGC by OCPD rating) and Table 250.66 (GEC by the
// largest ungrounded service conductor). 2023 edition; the AHJ-adopted edition
// governs. Free read-only at nfpa.org/freeaccess.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeEGCSize, computeGroundingElectrodeConductor } from "../../calc-electrical.js";

// --- NEC Table 250.122, authored from the standard: [ocpd_max_A, copper, aluminum] ---
const EGC_250_122 = [
  [15, "14", "12"], [20, "12", "10"], [60, "10", "8"], [100, "8", "6"],
  [200, "6", "4"], [300, "4", "2"], [400, "3", "1"], [500, "2", "1/0"],
  [600, "1", "2/0"], [800, "1/0", "3/0"], [1000, "2/0", "4/0"],
];

test("NEC 250.122: computeEGCSize pins every row and threshold (copper + aluminum)", () => {
  EGC_250_122.forEach(([maxA, cu, al], i) => {
    const prev = i > 0 ? EGC_250_122[i - 1][0] : 0;
    const midBelow = prev + (maxA - prev) / 2;
    // The row's own band rounds up to this row.
    assert.equal(computeEGCSize({ ocpd_A: midBelow, material: "copper" }).egc_awg, cu, `cu mid-below ${maxA} A`);
    assert.equal(computeEGCSize({ ocpd_A: maxA, material: "copper" }).egc_awg, cu, `cu at ${maxA} A`);
    assert.equal(computeEGCSize({ ocpd_A: midBelow, material: "aluminum" }).egc_awg, al, `al mid-below ${maxA} A`);
    // Just ABOVE the threshold must fall to the NEXT row -- this is what pins
    // the threshold value itself against an upward mutation.
    if (i + 1 < EGC_250_122.length) {
      const next = EGC_250_122[i + 1];
      assert.equal(computeEGCSize({ ocpd_A: maxA + 0.01, material: "copper" }).egc_awg, next[1], `cu just-above ${maxA} A -> next row`);
      assert.equal(computeEGCSize({ ocpd_A: maxA + 0.01, material: "aluminum" }).egc_awg, next[2], `al just-above ${maxA} A -> next row`);
    }
  });
});

// --- NEC Table 250.66, reachable columns, authored from the standard ---
// computeGroundingElectrodeConductor only ever reads the copper-service table's
// copper column and the aluminum-service table's aluminum column (the other two
// columns in the source table are unused reference data). Those are what this
// test can hold behaviorally. Rows: [max_kcmil, gec_size]. AWG-to-kcmil:
// 2 AWG = 66.36, 1/0 = 105.6, 3/0 = 167.8.
const GEC_COPPER_SERVICE = [
  [66.36, "8"], [105.6, "6"], [167.8, "4"], [350, "2"], [600, "1/0"], [1100, "2/0"], [Infinity, "3/0"],
];
const GEC_ALUMINUM_SERVICE = [
  [105.6, "6"], [167.8, "4"], [250, "2"], [500, "1/0"], [900, "3/0"], [1750, "4/0"], [Infinity, "250"],
];

function checkGecTable(rows, material) {
  rows.forEach(([maxKcmil, gec], i) => {
    const prev = i > 0 ? rows[i - 1][0] : 0;
    const finite = Number.isFinite(maxKcmil);
    const midBelow = finite ? prev + (maxKcmil - prev) / 2 : prev + 1000;
    // base_gec is the raw Table 250.66 lookup (no electrode cap); assert it.
    assert.equal(
      computeGroundingElectrodeConductor({ service_kcmil: midBelow, material, electrode_type: "water-pipe-or-steel" }).base_gec,
      gec, `${material} mid-below ${maxKcmil} kcmil`,
    );
    if (finite) {
      assert.equal(
        computeGroundingElectrodeConductor({ service_kcmil: maxKcmil, material, electrode_type: "water-pipe-or-steel" }).base_gec,
        gec, `${material} at ${maxKcmil} kcmil`,
      );
      if (i + 1 < rows.length) {
        assert.equal(
          computeGroundingElectrodeConductor({ service_kcmil: maxKcmil + 0.01, material, electrode_type: "water-pipe-or-steel" }).base_gec,
          rows[i + 1][1], `${material} just-above ${maxKcmil} kcmil -> next row`,
        );
      }
    }
  });
}

test("NEC 250.66: computeGroundingElectrodeConductor pins the copper-service column and thresholds", () => {
  checkGecTable(GEC_COPPER_SERVICE, "copper");
});

test("NEC 250.66: computeGroundingElectrodeConductor pins the aluminum-service column and thresholds", () => {
  checkGecTable(GEC_ALUMINUM_SERVICE, "aluminum");
});
