// NEC Table 250.66 grounding-electrode-conductor (GEC) sizing: value-pin +
// electrode-cap mechanics (calc-electrical.js).
//
// _GEC_250_66 maps the largest ungrounded service conductor (kcmil) to the
// required GEC size, with separate threshold ladders for a copper and an
// aluminum service. The mutation screen (docs/table-mutation-screen.md) found
// its numbers held by no test. An undersized GEC compromises the grounding path,
// so every band and the 250.66(A)-(C) electrode caps are value-pinned to the
// published NEC table -- the expected sizes are authored from NEC 250.66, never
// read back from the code.
//
// computeGroundingElectrodeConductor returns base_gec (the uncapped table size)
// and required_gec (after any electrode cap). The test drives it at a service
// area inside each band and at the exact band boundaries.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeGroundingElectrodeConductor } from "../../calc-electrical.js";

// Read the uncapped Table 250.66 size: a water-pipe / structural-steel electrode
// takes no 250.66(A)-(C) cap.
const base = (service_kcmil, material) =>
  computeGroundingElectrodeConductor({ service_kcmil, material, electrode_type: "water-pipe" }).base_gec;

// NEC Table 250.66, COPPER service conductor -> copper GEC.
// 2 AWG (66.36 kcmil) or smaller: 8; 1/0 (105.6) or smaller: 6; 3/0 (167.8): 4;
// >3/0..350: 2; >350..600: 1/0; >600..1100: 2/0; >1100: 3/0.
const COPPER = [
  { kcmil: 60, gec: "8" },
  { kcmil: 100, gec: "6" },
  { kcmil: 150, gec: "4" },
  { kcmil: 300, gec: "2" },
  { kcmil: 500, gec: "1/0" },
  { kcmil: 1000, gec: "2/0" },
  { kcmil: 1500, gec: "3/0" },
];

// NEC Table 250.66, ALUMINUM / copper-clad service conductor -> aluminum GEC.
// 1/0 (105.6) or smaller: 6; 3/0 (167.8): 4; 250: 2; >250..500: 1/0;
// >500..900: 3/0; >900..1750: 4/0; >1750: 250 kcmil.
const ALUMINUM = [
  { kcmil: 100, gec: "6" },
  { kcmil: 150, gec: "4" },
  { kcmil: 250, gec: "2" },
  { kcmil: 500, gec: "1/0" },
  { kcmil: 900, gec: "3/0" },
  { kcmil: 1750, gec: "4/0" },
  { kcmil: 2000, gec: "250" },
];

test("NEC 250.66: copper-service GEC matches the table in every band", () => {
  for (const { kcmil, gec } of COPPER) {
    assert.equal(base(kcmil, "copper"), gec, `${kcmil} kcmil Cu service -> ${gec} AWG Cu GEC`);
  }
});

test("NEC 250.66: aluminum-service GEC matches the table in every band", () => {
  for (const { kcmil, gec } of ALUMINUM) {
    assert.equal(base(kcmil, "aluminum"), gec, `${kcmil} kcmil Al service -> ${gec} Al GEC`);
  }
});

test("NEC 250.66: the band boundaries fall at the exact AWG/kcmil breakpoints", () => {
  // Copper: 2 AWG = 66.36 kcmil is the top of the 8-AWG band; just above steps to 6.
  assert.equal(base(66.36, "copper"), "8", "2 AWG (66.36 kcmil) still takes 8 AWG");
  assert.equal(base(66.37, "copper"), "6", "just above 2 AWG steps to 6 AWG");
  // Copper: 350 kcmil is the top of the 2-AWG band; just above steps to 1/0.
  assert.equal(base(350, "copper"), "2", "350 kcmil still takes 2 AWG");
  assert.equal(base(350.01, "copper"), "1/0", "just above 350 kcmil steps to 1/0");
  // Aluminum: 250 kcmil is the top of the 2-AWG band; just above steps to 1/0.
  assert.equal(base(250, "aluminum"), "2", "250 kcmil Al still takes 2 AWG");
  assert.equal(base(250.01, "aluminum"), "1/0", "just above 250 kcmil Al steps to 1/0");
});

test("NEC 250.66: the required GEC never shrinks as the service conductor grows", () => {
  for (const material of ["copper", "aluminum"]) {
    const sizes = [50, 100, 150, 250, 300, 500, 900, 1000, 1500, 2000];
    let prevArea = -1;
    for (const kcmil of sizes) {
      const r = computeGroundingElectrodeConductor({ service_kcmil: kcmil, material, electrode_type: "water-pipe" });
      // Convert the returned AWG/kcmil size to a comparable circular-mil area.
      const AREA = { "8": 16.51, "6": 26.24, "4": 41.74, "2": 66.36, "1/0": 105.6, "2/0": 133.1, "3/0": 167.8, "4/0": 211.6, "250": 250 };
      const area = AREA[r.base_gec];
      assert.ok(area >= prevArea, `${material} ${kcmil} kcmil: GEC ${r.base_gec} must not be smaller than the previous band`);
      prevArea = area;
    }
  }
});

test("NEC 250.66(A)-(C): the electrode caps limit the GEC to the sole-connection size", () => {
  // Large service (3/0 Cu base), so each cap actually bites.
  const big = (electrode_type, material = "copper") =>
    computeGroundingElectrodeConductor({ service_kcmil: 1500, material, electrode_type }).required_gec;
  // 250.66(A): rod/pipe/plate caps at 6 AWG copper, 4 AWG aluminum.
  assert.equal(big("rod-pipe-plate", "copper"), "6", "rod/pipe/plate Cu cap = 6 AWG");
  assert.equal(big("rod-pipe-plate", "aluminum"), "4", "rod/pipe/plate Al cap = 4 Al");
  // 250.66(B): concrete-encased caps at 4 AWG copper.
  assert.equal(big("concrete-encased", "copper"), "4", "concrete-encased Cu cap = 4 AWG");
  // 250.66(C): ground ring caps at the 2 AWG minimum ring (copper).
  assert.equal(big("ground-ring", "copper"), "2", "ground-ring Cu cap = 2 AWG");
  // A water-pipe / structural-steel electrode takes the full table size, uncapped.
  assert.equal(big("water-pipe", "copper"), "3/0", "water-pipe electrode uncapped");
});

test("NEC 250.66(A): a cap never upsizes a GEC that is already smaller than the cap", () => {
  // 60 kcmil Cu service -> 8 AWG base, which is smaller than the 6 AWG rod cap.
  const r = computeGroundingElectrodeConductor({ service_kcmil: 60, material: "copper", electrode_type: "rod-pipe-plate" });
  assert.equal(r.base_gec, "8");
  assert.equal(r.required_gec, "8", "the cap must not enlarge an already-smaller GEC");
});

test("NEC 250.66: a non-positive service area and an unknown material are refused", () => {
  assert.ok(computeGroundingElectrodeConductor({ service_kcmil: 0, material: "copper" }).error);
  assert.ok(computeGroundingElectrodeConductor({ service_kcmil: 250, material: "steel" }).error);
});
