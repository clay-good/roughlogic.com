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

// --- NEC 250.66(A)-(C) electrode caps: the base table above is uncapped; a
// sole connection to certain electrodes limits the GEC to a fixed size. Values
// authored from the NEC sections, not the code. ---
test("NEC 250.66(A)-(C): the electrode caps limit the required GEC to the sole-connection size", () => {
  // A 1500 kcmil service gives a 3/0 Cu base, so every cap actually bites.
  const req = (electrode_type, material = "copper") =>
    computeGroundingElectrodeConductor({ service_kcmil: 1500, material, electrode_type }).required_gec;
  // 250.66(A): rod / pipe / plate caps at 6 AWG copper, 4 AWG aluminum.
  assert.equal(req("rod-pipe-plate", "copper"), "6", "250.66(A) rod/pipe/plate Cu cap = 6 AWG");
  assert.equal(req("rod-pipe-plate", "aluminum"), "4", "250.66(A) rod/pipe/plate Al cap = 4");
  // 250.66(B): concrete-encased caps at 4 AWG copper.
  assert.equal(req("concrete-encased", "copper"), "4", "250.66(B) concrete-encased Cu cap = 4 AWG");
  // 250.66(C): ground ring caps at the 2 AWG minimum ring (copper).
  assert.equal(req("ground-ring", "copper"), "2", "250.66(C) ground-ring Cu cap = 2 AWG");
  // A water-pipe / structural-steel electrode takes the full table size, uncapped.
  assert.equal(req("water-pipe-or-steel", "copper"), "3/0", "water-pipe / steel electrode uncapped");
});

test("NEC 250.66(A): a cap never upsizes a GEC that is already smaller than the cap", () => {
  // 60 kcmil Cu service -> 8 AWG base, smaller than the 6 AWG rod cap, so it stays 8.
  const r = computeGroundingElectrodeConductor({ service_kcmil: 60, material: "copper", electrode_type: "rod-pipe-plate" });
  assert.equal(r.base_gec, "8");
  assert.equal(r.required_gec, "8", "the cap must not enlarge an already-smaller GEC");
});

test("NEC 250.66: a non-positive service area and an unknown material are refused", () => {
  assert.ok(computeGroundingElectrodeConductor({ service_kcmil: 0, material: "copper" }).error);
  assert.ok(computeGroundingElectrodeConductor({ service_kcmil: 250, material: "steel" }).error);
});
